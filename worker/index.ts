import handler from "vinext/server/fetch-handler";
import { runWithConnectorBinding } from "../lib/connector-context";
import type { ConnectorBinding } from "../lib/connector-contract.mjs";
import { AuthUnavailableError, createRequestAuth, isLocalAuth, safeReturnPath } from "../lib/auth";
import { photoStorageAvailable, signInAvailable } from "../lib/supabase-health";
import { runWithIdentity } from "../lib/auth-context";
import { runScheduledRentBills } from "../lib/rental-billing-jobs";
import { createListingReminders, createRentReminders, dispatchNotifications, notificationMaintenance, pushConfiguration } from "../lib/notification-jobs";
import { pushDeviceCookie, removePushDevice } from "../lib/notifications-server";
import { serveTutorialVideo, TUTORIAL_VIDEO_PATH } from "../lib/tutorial-video";
import tutorialMedia from "../public/tutorial/malapit-how-to-media.json";
import { publicAddressRedirect } from "../lib/public-address.mjs";
import { isPublicDiscoveryPath, publicDiscoveryResponse } from "../lib/public-discovery";

const worker = {
  async scheduled(controller: ScheduledController, env: Cloudflare.Env) {
    if (!env.DB) throw new Error("The billing database is unavailable.");
    const result = await runScheduledRentBills(env.DB, new Date(controller.scheduledTime));
    console.log("Malapit automatic billing", JSON.stringify(result));
    const now=new Date(controller.scheduledTime);
    await notificationMaintenance(env.DB,now);
    await createRentReminders(env.DB,now);
    // A full billing pass uses most of the free D1 query allowance. Listing
    // reminders are not time-critical and can wait for the next pass.
    if(result.checked<8)await createListingReminders(env.DB,now);
    await dispatchNotifications(env.DB,pushConfiguration(env),now);
    if(now.getUTCMinutes()<5&&!await photoStorageAvailable(env))console.error("Supabase photo storage did not respond. Check whether the project is paused.");
  },
  async fetch(request: Request, env: Cloudflare.Env, ctx: ExecutionContext<{ CONNECTORS?: ConnectorBinding }>) {
    const addressRedirect = publicAddressRedirect(request);
    if (addressRedirect) return addressRedirect;
    const url = new URL(request.url);
    if (url.pathname === TUTORIAL_VIDEO_PATH) return serveTutorialVideo(request, env.ASSETS, tutorialMedia.bytes);
    if (isPublicDiscoveryPath(url.pathname)) {
      return publicDiscoveryResponse(request, () => runWithIdentity(null, () => handler.fetch(request, env, ctx)));
    }
    if (url.pathname === "/auth/health") {
      if (request.method !== "GET") return new Response(null, { status: 405, headers: { Allow: "GET" } });
      const signIn = isLocalAuth(request, env) || await signInAvailable(env);
      return Response.json({ signIn }, { status: signIn ? 200 : 503, headers: { "Cache-Control": "no-store", "X-Robots-Tag": "noindex" } });
    }
    let auth;
    try { auth = createRequestAuth(request, env); }
    catch {
      return new Response("Malapit testing is being set up. Please try again later.", { status: 503, headers: { "Cache-Control": "no-store" } });
    }
    if (url.pathname === "/auth/callback") {
      const ok = request.method === "GET" && !url.searchParams.has("error") && await auth.callback(url.searchParams.get("code") ?? "");
      return auth.response(new Response(null, { status: 302, headers: { Location: ok ? safeReturnPath(url.searchParams.get("return_to")) : "/?auth=failed", "Referrer-Policy": "no-referrer" } }));
    }
    if (url.pathname === "/auth/signin" || url.pathname === "/auth/signout") {
      if (request.method !== "GET") return new Response(null, { status: 405, headers: { Allow: "GET" } });
      const origin = request.headers.get("origin");
      if ((origin && origin !== url.origin) || request.headers.get("sec-fetch-site") === "cross-site") return new Response(null, { status: 403 });
      const signOut = url.pathname === "/auth/signout";
      if (!auth.local && !signOut && !auth.ready) return auth.response(new Response("Sign-in is being prepared. Please try again later.", { status: 503 }));
      let location = safeReturnPath(url.searchParams.get("return_to"));
      if (signOut) {
        // The device cookie is an opaque, HttpOnly capability for this browser.
        // Stop its deliveries before dropping the session, including expired sessions.
        try { await removePushDevice(request); } catch { console.warn("Device cleanup was unavailable during sign-out. Private push content still requires the current session."); }
        await auth.signOut();
      }
      else if (!auth.local) {
        try { location = await auth.signIn(location); }
        catch (error) { return auth.response(new Response(null, { status: 302, headers: { Location: error instanceof AuthUnavailableError ? "/?auth=unavailable" : "/?auth=failed" } })); }
      }
      const redirectHeaders=new Headers({Location:location,"Cache-Control":"private, no-store"});
      if(signOut)redirectHeaders.append("Set-Cookie",pushDeviceCookie(null,request));
      if(auth.local)redirectHeaders.append("Set-Cookie",`__malapit_local_auth=${signOut ? "" : ["renter", "other"].includes(url.searchParams.get("test_as") ?? "") ? url.searchParams.get("test_as") : "1"}; Path=/; HttpOnly; SameSite=Lax${signOut ? "; Max-Age=0" : ""}`);
      return auth.response(new Response(null, { status:302, headers:redirectHeaders }));
    }
    const user = await auth.identity(url.pathname === "/api/data" || url.pathname === "/api/promotions" || url.pathname.startsWith("/api/promotions/") || /^\/api\/inquiries\/[^/]+\/viewings$/.test(url.pathname) || url.pathname === "/api/rentals" || url.pathname.startsWith("/api/rentals/") || url.pathname === "/api/notifications" || url.pathname.startsWith("/api/notifications/"));
    let binding = ctx.props?.CONNECTORS;
    // Local preview emulates the same request-scoped capability. This branch and
    // the auxiliary service binding are absent from production builds.
    if (import.meta.env.DEV && !binding && env.CONNECTORS) {
      const preview = env.CONNECTORS;
      const expiresAt = Date.now() + 60_000;
      binding = {
        async getContext() {
          if (Date.now() >= expiresAt) return { status: "request_context_expired" };
          return preview.getContext?.() ?? { status: "binding_unavailable" };
        },
        async invoke(connectorId, actionName, args) {
          if (Date.now() >= expiresAt) {
            return { status: "request_context_expired", message: "This request has expired. Please try again." };
          }
          return preview.invoke(connectorId, actionName, args);
        },
      };
    }
    const response = await runWithIdentity(user, () => runWithConnectorBinding(binding, () => handler.fetch(request, env, ctx)));
    if(env.DB&&user&&response.ok&&["POST","PATCH"].includes(request.method)&&(/^\/api\/(rentals|inquiries|promotions)(\/|$)/.test(url.pathname)||url.pathname==="/api/notifications/push/test")){
      ctx.waitUntil(dispatchNotifications(env.DB,pushConfiguration(env)).catch(()=>console.warn("Notification delivery will retry on the next scheduled check.")));
    }
    const result = auth.response(response);
    // Account/query views are not separate public search results. Photos remain
    // crawlable for property previews; API records never become search pages.
    if ((url.pathname === "/" && url.searchParams.size > 0) || (url.pathname.startsWith("/api/") && !url.pathname.startsWith("/api/media/")) || response.status >= 400) {
      result.headers.set("X-Robots-Tag", "noindex, follow");
    }
    return result;
  },
};

export default worker;
