"use client";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { ArrowDownUp, ArrowRight, Bath, Bell, BedDouble, Building2, Check, CheckCircle2, ChevronDown, ChevronLeft, ChevronRight, CircleHelp, Compass, DoorOpen, Heart, House, Info, LayoutGrid, LoaderCircle, LogOut, Megaphone, Map, MapPin, Maximize, MessageCircle, Pencil, Plus, RefreshCw, Search, ShieldCheck, SlidersHorizontal, UserRound, X } from "lucide-react";
import { AMENITIES, DEFAULT_CITY, PROPERTY_TYPES, money, type AppData, type Listing } from "../lib/types";
import { DEMO_LISTINGS } from "../lib/demo";
import { api } from "../lib/client";
import RentalMap, { type MapBounds } from "./rental-map";
import HomeDetail from "./home-detail";
import Inbox from "./inquiry-inbox";
import AvailabilityNote from "./availability-note";
import OwnerAvailability from "./owner-availability";
import InstallApp from "./install-app";
import Notifications from "./notifications";
import { isListingVisible, needsAvailabilityReminder } from "../lib/availability";
import ListingForm from "./listing-form";
import { CityHomeAlert, SavedHomeAlerts } from "./home-alerts";
import Promotions from "./promotions";
import { isSponsored, splitSponsored } from "../lib/promotions";
import MyRentals from "./my-rentals";
import { Empty, Logo, Modal, SignIn } from "./ui";
import { PILOT_LIMITS } from "../lib/pilot-limits";
import { nearbyHomes, NEARBY_RADIUS_KM } from "../lib/nearby-homes";
import { isMetroManilaCity, type LocationIndex } from "../lib/philippine-locations";
import { listingMatchesRentalPlace, lookupRentalPlaces, popularRentalPlaces, resolveRentalPlace, type RentalPlace } from "../lib/rental-location-search";
import { RELEASE_LABEL } from "../lib/release";
import { rentalPath } from "../lib/public-rentals";

const EMPTY_DATA: AppData = { session: null, listings: [], myListings: [], reviewListings: [], savedIds: [], homeAlerts: [], inquiries: [], reports: [] };
type Nav = "explore" | "saved" | "listings" | "inbox" | "review" | "rentals" | "promotions";
type Filters = { type: string; maxPrice: number; beds: number; amenities: string[]; moveIn: string };
const DEFAULT_FILTERS: Filters = { type: "All homes", maxPrice: 1000000, beds: -1, amenities: [], moveIn: "" };
const typeIcons = [LayoutGrid, Building2, Building2, House, DoorOpen, BedDouble];
const normalize = (s: string) => s.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "");
const statusLabel = (s: string) => ({ pending: "In review", published: "Published", paused: "Paused", rented: "Rented", changes_requested: "Needs changes", withdrawn: "Withdrawn" }[s] || s);

export default function RentalApp() {
  const [data, setData] = useState<AppData>(EMPTY_DATA), [loaded, setLoaded] = useState(false), [loadError, setLoadError] = useState("");
  const [nav, setNav] = useState<Nav>("explore"), [query, setQuery] = useState(DEFAULT_CITY.name), [searchText, setSearchText] = useState(DEFAULT_CITY.name);
  const [filters, setFilters] = useState<Filters>(DEFAULT_FILTERS), [sort, setSort] = useState("recommended"), [showDemo, setShowDemo] = useState(false);
  const [center, setCenter] = useState<[number, number]>([DEFAULT_CITY.lat, DEFAULT_CITY.lng]), [zoom, setZoom] = useState(DEFAULT_CITY.zoom);
  const [bounds, setBounds] = useState<MapBounds | null>(null);
  const [initialInquiry, setInitialInquiry] = useState(false);
  const [hovered, setHovered] = useState(""), [detail, setDetail] = useState<Listing | null>(null), [panel, setPanel] = useState<"filters" | "about" | "signin" | null>(null);
  const [selectedHomeId, setSelectedHomeId] = useState(""), [mapFocusRequest, setMapFocusRequest] = useState(0), [mapViewRequest, setMapViewRequest] = useState(0);
  const mapPanel = useRef<HTMLElement | null>(null);
  const [editing, setEditing] = useState<Listing | null>(null), [listingForm, setListingForm] = useState(false), [accountMenu, setAccountMenu] = useState(false);
  const [suggestions, setSuggestions] = useState(false), [mobileMap, setMobileMap] = useState(false), [busy, setBusy] = useState(false);
  const [locationIndex, setLocationIndex] = useState<LocationIndex | null>(null), [searchedPlace, setSearchedPlace] = useState<RentalPlace | null>(null);
  const [placeLookup, setPlaceLookup] = useState<{ value: string; places: RentalPlace[] } | null>(null), [placeLoading, setPlaceLoading] = useState(false);
  const [placeError, setPlaceError] = useState(""), [activePlace, setActivePlace] = useState(-1), [placeRetry, setPlaceRetry] = useState(0);
  const placeRequest = useRef(0), searchRequest = useRef(0);
  const [toast, setToast] = useState<{ message: string; error: boolean } | null>(null);
  const [now, setNow] = useState(() => Date.now());
  const refreshRequest = useRef(0);
  const notify = useCallback((message: string, error = false) => setToast({ message, error }), []);
  const refresh = useCallback(async () => {
    const request = ++refreshRequest.current;
    const result = await api<AppData>("/api/data", undefined, "GET");
    if (request === refreshRequest.current) { setData(result); setNow(Date.now()); setLoadError(""); }
    return result;
  }, []);
  useEffect(() => {
    const tick = () => setNow(Date.now());
    const resume = () => { tick(); if (document.visibilityState === "visible") void refresh().catch(() => {}); };
    const timer = setInterval(tick, 60_000);
    window.addEventListener("focus", resume);
    document.addEventListener("visibilitychange", resume);
    return () => { clearInterval(timer); window.removeEventListener("focus", resume); document.removeEventListener("visibilitychange", resume); };
  }, [refresh]);
  useEffect(() => {
    refresh().then(result => {
      const params = new URLSearchParams(window.location.search), id = params.get("home"), requestedNav = params.get("view");
      if (["failed", "unavailable"].includes(params.get("auth") || "")) { notify(params.get("auth") === "unavailable" ? "Sign-in is temporarily unavailable. You can still browse homes. Please try again later." : "We couldn't finish signing you in. Please try again.", true); params.delete("auth"); window.history.replaceState(null, "", window.location.pathname + (params.size ? `?${params}` : "")); }
      if (id) { const home = [...result.listings, ...result.myListings, ...DEMO_LISTINGS].find(p => p.id === id); if (home) { setDetail(home); setCenter([home.lat, home.lng]); setZoom(14); setQuery(home.city); setSearchText(home.city); setSelectedHomeId(home.id); if (params.get("inquire") === "1") { setInitialInquiry(true); if (!result.session) setPanel("signin"); } } }
      if (params.get("new") === "1") { if (result.session) setListingForm(true); else setPanel("signin"); }
      if (requestedNav === "rentals" || requestedNav === "promotions") setNav(requestedNav);
      if (result.session && ["saved", "listings", "inbox", "review"].includes(requestedNav || "")) setNav(requestedNav as Nav);
      if (result.session && requestedNav === "saved") { setQuery(""); setSearchText(""); setCenter([12.4, 122]); setZoom(6); }
    }).catch(e => setLoadError(e.message)).finally(() => setLoaded(true));
  }, [refresh]);
  useEffect(() => { if (!toast) return; const timer = setTimeout(() => setToast(null), 5000); return () => clearTimeout(timer); }, [toast]);
  useEffect(() => { if (!accountMenu) return; const close = () => setAccountMenu(false); document.addEventListener("click", close); return () => document.removeEventListener("click", close); }, [accountMenu]);
  useEffect(() => {
    const request = ++placeRequest.current;
    if (!suggestions || searchText.trim().length < 2) { setPlaceLoading(false); return; }
    setPlaceLoading(true);
    const timer = setTimeout(() => {
      lookupRentalPlaces(searchText, searchedPlace?.city.label || query).then(result => {
        if (request !== placeRequest.current) return;
        setLocationIndex(result.index); setPlaceLookup({ value: searchText, places: result.places }); setPlaceLoading(false);
      }).catch(() => { if (request === placeRequest.current) { setPlaceLoading(false); setPlaceError("We couldn’t load places. Try again."); } });
    }, 180);
    return () => { clearTimeout(timer); ++placeRequest.current; };
  }, [searchText, suggestions, placeRetry, searchedPlace?.city.label, query]);
  const suggestedPlaces = placeLookup?.value === searchText ? placeLookup.places.slice(0, 8) : [];
  const homes = useMemo(() => [...data.listings.filter(home => isListingVisible(home, now)), ...(showDemo ? DEMO_LISTINGS : [])], [data.listings, showDemo, now]);
  const reminders = useMemo(() => data.myListings.filter(home => needsAvailabilityReminder(home, now)).sort((a, b) => (Date.parse(a.confirmedAt) || 0) - (Date.parse(b.confirmedAt) || 0)), [data.myListings, now]);
  const managedHomes = useMemo(() => [...reminders, ...data.myListings.filter(home => !reminders.some(reminder => reminder.id === home.id))], [data.myListings, reminders]);
  const currentDetail = detail ? data.myListings.find(home => home.id === detail.id) || data.listings.find(home => home.id === detail.id) || detail : null;
  const filtered = useMemo(() => homes.filter(p => (filters.type === "All homes" || p.type === filters.type) && p.price <= filters.maxPrice && (filters.beds < 0 || (filters.beds === 0 ? p.bedrooms === 0 : p.bedrooms >= filters.beds)) && filters.amenities.every(a => p.amenities.includes(a)) && (!filters.moveIn || p.availableFrom <= filters.moveIn)), [homes, filters]);
  const matches = useMemo(() => {
    let items = filtered.filter(p => {
      const term = normalize(query.trim()), haystack = normalize(`${p.title} ${p.city} ${p.neighborhood} ${p.address} ${p.description}`);
      const areaMatch = bounds ? true : searchedPlace && locationIndex ? listingMatchesRentalPlace(p, searchedPlace, locationIndex.cities) : !term || term === "philippines" || (term === "metro manila" ? isMetroManilaCity(p.city) : haystack.includes(term));
      return areaMatch && (nav !== "saved" || data.savedIds.includes(p.id)) && (!bounds || (p.lat >= bounds.south && p.lat <= bounds.north && p.lng >= bounds.west && p.lng <= bounds.east));
    });
    if (sort === "low") items = [...items].sort((a, b) => a.price - b.price);
    if (sort === "high") items = [...items].sort((a, b) => b.price - a.price);
    if (sort === "new") items = [...items].sort((a, b) => b.createdAt.localeCompare(a.createdAt));
    return items;
  }, [filtered, query, searchedPlace, locationIndex, nav, data.savedIds, sort, bounds]);
  const nearby = useMemo(() => nav !== "explore" || matches.length || (!query && !bounds) ? []
    : nearbyHomes(filtered, bounds ? [(bounds.south + bounds.north) / 2, (bounds.west + bounds.east) / 2] : center), [nav, matches, query, bounds, filtered, center]);
  const shown = matches.length ? matches : nearby;
  useEffect(() => {
    setSelectedHomeId(id => shown.some(home => home.id === id) ? id : "");
    setHovered(id => shown.some(home => home.id === id) ? id : "");
  }, [shown]);
  const placement = useMemo(() => splitSponsored(matches, nav === "explore" && !showDemo, now), [matches, nav, showDemo, now]);
  const selectedHome = shown.find(home => home.id === selectedHomeId);
  const filterCount = (filters.type !== "All homes" ? 1 : 0) + (filters.maxPrice < 1000000 ? 1 : 0) + (filters.beds >= 0 ? 1 : 0) + filters.amenities.length + (filters.moveIn ? 1 : 0);
  function openHome(home: Listing) { if (shown.some(p => p.id === home.id)) setSelectedHomeId(home.id); setInitialInquiry(false); setDetail(home); const url = new URL(window.location.href); url.searchParams.delete("inquire"); url.searchParams.set("home", home.id); window.history.replaceState(null, "", url); }
  function focusHome(home: Listing) {
    setSelectedHomeId(home.id); setHovered(""); setMapFocusRequest(n => n + 1); setMobileMap(true);
    if (window.matchMedia("(max-width: 760px)").matches) requestAnimationFrame(() => mapPanel.current?.scrollIntoView({
      behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth", block: "nearest",
    }));
  }
  function closeHome() { setDetail(null); setInitialInquiry(false); const url = new URL(window.location.href); url.searchParams.delete("home"); url.searchParams.delete("inquire"); window.history.replaceState(null, "", url); }
  function go(next: Nav) {
    ++searchRequest.current; setSuggestions(false); setPlaceLoading(false);
    if (next !== "explore" && !data.session) {
      if (next === "rentals" || next === "promotions") { setNav(next); setMobileMap(false); const url = new URL(window.location.href); url.searchParams.set("view", next); window.history.replaceState(null, "", url); }
      setPanel("signin"); return;
    }
    setNav(next); setMobileMap(false); setAccountMenu(false); setSelectedHomeId(""); setHovered(""); closeHome();
    const url = new URL(window.location.href); if (next === "explore") url.searchParams.delete("view"); else url.searchParams.set("view", next); url.searchParams.delete("new"); if (next !== "inbox") url.searchParams.delete("inquiry"); if (next !== "rentals") url.searchParams.delete("invite"); if (next !== "promotions") for (const key of ["promotion","listing","admin"]) url.searchParams.delete(key); window.history.replaceState(null, "", url);
    if (next === "saved") { setSearchedPlace(null); setQuery(""); setSearchText(""); setBounds(null); setFilters(DEFAULT_FILTERS); setCenter([12.4, 122]); setZoom(6); }
  }
  function applySearch(value: string, point: [number, number], level: number, place: RentalPlace | null = null) {
    setSearchedPlace(place); setQuery(value); setSearchText(value); setBounds(null); setSuggestions(false); setPlaceLoading(false); setPlaceError(""); setActivePlace(-1); setSelectedHomeId(""); setHovered(""); setMapViewRequest(n => n + 1);
    setCenter(point); setZoom(level);
    if (place?.approximate) notify(place.kind === "barangay" ? "Showing the city overview. A map point for this barangay isn’t available yet." : "Showing the province overview. A map point for this municipality isn’t available yet.");
  }
  function resetMapToSearch() {
    ++searchRequest.current;
    setBounds(null); setSearchText(query); setSuggestions(false); setPlaceLoading(false); setPlaceError(""); setActivePlace(-1); setSelectedHomeId(""); setHovered("");
    // center and zoom retain the last submitted search, even after manual map movement.
    setMapViewRequest(n => n + 1);
  }
  async function search(value = searchText, selected?: RentalPlace) {
    const request = ++searchRequest.current;
    value = value.trim(); setPlaceError("");
    const choice = selected || (value === searchText && suggestions && activePlace >= 0 ? suggestedPlaces[activePlace] : undefined);
    if (choice) { applySearch(choice.label, choice.center, choice.zoom, choice); return; }
    if (!value || normalize(value) === "philippines") { applySearch("", [12.4, 122], 6); return; }
    if (normalize(value) === "metro manila") { applySearch("Metro Manila", [14.565, 121.035], 12); return; }
    setPlaceLoading(true); setSuggestions(true);
    try {
      const result = await lookupRentalPlaces(value, searchedPlace?.city.label || query);
      if (request !== searchRequest.current) return;
      setLocationIndex(result.index); setPlaceLookup({ value, places: result.places });
      const place = resolveRentalPlace(result.index, result.places, value);
      if (place) { applySearch(place.label, place.center, place.zoom, place); return; }
      if (result.places.length) { setPlaceError("Choose the correct place below. Add its city or province to narrow the list."); return; }
      const home = homes.find(p => normalize(`${p.title} ${p.city} ${p.neighborhood} ${p.address}`).includes(normalize(value)));
      if (home) { applySearch(value, [home.lat, home.lng], 14); return; }
      setPlaceError("We couldn’t find that place. Try its full name, city, or province.");
    } catch { if (request === searchRequest.current) setPlaceError("We couldn’t load places. Try again."); }
    finally { if (request === searchRequest.current) setPlaceLoading(false); }
  }
  async function save(home: Listing) {
    if (!data.session) { setPanel("signin"); return; }
    if (busy) return;
    setBusy(true); const saved = !data.savedIds.includes(home.id);
    try { await api("/api/saved", { listingId: home.id, saved }); await refresh(); notify(saved ? "Rental saved." : "Rental removed from saved homes."); }
    catch (e) { notify(e instanceof Error ? e.message : "Please try again.", true); } finally { setBusy(false); }
  }
  async function listingAction(home: Listing, action: string, reason?: string) {
    if (busy) return; setBusy(true);
    try { await api(`/api/listings/${home.id}`, { action, reason }, "PATCH"); await refresh(); notify(({ approve: "Listing approved and published.", reject: "Changes requested from the lister.", confirm: "Confirmed available. This rental is visible in search for another 14 days.", pause: "Listing paused.", rent: "Marked as rented. Removed from search.", resubmit: "Listing submitted for review." } as Record<string, string>)[action]); }
    catch (e) { notify(e instanceof Error ? e.message : "Please try again.", true); } finally { setBusy(false); }
  }
  function createListing() { setAccountMenu(false); if (!data.session) { setPanel("signin"); return; } setEditing(null); setListingForm(true); }
  const propertyCard = (home: Listing) => <PropertyCard key={home.id} home={home} now={now} selected={home.id === selectedHomeId} saved={data.savedIds.includes(home.id)} onSave={() => save(home)} onLocate={() => focusHome(home)} onOpen={() => openHome(home)} onHover={value => setHovered(current => value ? home.id : current === home.id ? "" : current)} />;
  const browse = nav === "explore" || nav === "saved";
  return <div className={`app-shell ${browse ? "browse-shell" : "workspace-shell"} ${browse && mobileMap ? "is-mobile-map" : ""}`}>
    <header className="site-header"><button className="brand-link" aria-label="Malapit home" onClick={() => go("explore")}><Logo /></button><nav className="main-nav" aria-label="Main navigation"><button className={nav === "explore" ? "active" : ""} onClick={() => go("explore")}>Explore rentals</button><button className={nav === "saved" ? "active" : ""} onClick={() => go("saved")}>Saved homes{data.savedIds.length > 0 && <span className="nav-count">{data.savedIds.length}</span>}</button><button className={nav === "inbox" ? "active" : ""} onClick={() => go("inbox")}>Inquiries{data.inquiries.length > 0 && <span className="nav-count">{data.inquiries.length}</span>}</button><button className={nav === "rentals" ? "active" : ""} onClick={() => go("rentals")}>My Rentals</button></nav>
      <div className="header-actions"><InstallApp /><Notifications session={data.session} /><button className="list-place-button" aria-label="List your place" onClick={createListing}><Plus size={17} /><span>List your place</span></button><div className="account-container"><button className="account-button" aria-label="Open account menu" aria-expanded={accountMenu} onClick={e => { e.stopPropagation(); if (data.session) setAccountMenu(p => !p); else setPanel("signin"); }}>{data.session ? <span>{data.session.displayName.slice(0, 1).toUpperCase()}</span> : <UserRound size={18} />}<ChevronDown size={12} /></button>{accountMenu && <div className="account-menu" onClick={e => e.stopPropagation()}><div className="account-identity"><strong>{data.session?.displayName}</strong><span>{data.session?.email}</span></div><button onClick={() => go("explore")}><Search size={16} />Explore rentals</button><button onClick={() => go("saved")}><Heart size={16} />Saved homes</button><button onClick={() => go("rentals")}><House size={16} />My Rentals</button><button onClick={() => go("listings")}><House size={16} />My listings{reminders.length > 0 && <span className="nav-count">{reminders.length} to confirm</span>}</button><button onClick={() => go("inbox")}><MessageCircle size={16} />My inquiries</button><button onClick={() => go("promotions")}><Megaphone size={16}/>Promotions</button>{data.session?.isAdmin && <button onClick={() => go("review")}><ShieldCheck size={16} />Review listings</button>}<a href="/guide"><CircleHelp size={16} />Watch the quick guide</a><button onClick={() => { setPanel("about"); setAccountMenu(false); }}><CircleHelp size={16} />How Malapit works</button><a href="/auth/signout?return_to=/" target="_top"><LogOut size={16} />Sign out</a></div>}</div></div>
    </header>
    {loaded && data.session && reminders.length > 0 && nav !== "listings" && <aside className="availability-reminder-banner" aria-label="Availability reminder">
      <Bell size={17} /><span><strong>{reminders.length} {reminders.length === 1 ? "rental needs" : "rentals need"} an availability check.</strong> Confirm what is still available.</span><button onClick={() => go("listings")}>Review listings<ArrowRight size={14} /></button>
    </aside>}
    {loadError && <div className="load-error" role="alert">We couldn't load your account or published listings.<button onClick={() => refresh().catch(e => setLoadError(e.message))}>Try again</button></div>}
    {browse ? <>
      <section className="intro"><div><p className="eyebrow"><span className="welcome-dot" />Welcome to Malapit</p><h1>{nav === "saved" ? "Your saved rentals" : "Let’s find your next home."}</h1><p className="intro-description">{nav === "saved" ? "Compare the places you have saved." : "Browse the map, compare rents, and find your kind of place."}</p></div><div className="intro-aside"><span className="country-pill"><MapPin size={16} />Philippines</span><span>Search by city or neighborhood.</span></div></section>
      <div className="search-toolbar"><form className="search-bar" onSubmit={e => { e.preventDefault(); void search(); }}><MapPin size={21} className="search-pin" /><div className="location-input" onBlur={event => { if (!event.currentTarget.contains(event.relatedTarget as Node | null)) setSuggestions(false); }}><label htmlFor="location-search">Where do you want to live?</label>
        <input id="location-search" maxLength={160} autoComplete="off" role="combobox" aria-autocomplete="list" aria-expanded={suggestions} aria-controls="location-search-options" aria-activedescendant={suggestions && activePlace >= 0 && suggestedPlaces[activePlace] ? `location-option-${activePlace}` : undefined} value={searchText} placeholder="City, municipality, or barangay" onChange={e => { ++searchRequest.current; ++placeRequest.current; setSearchText(e.target.value); setSuggestions(true); setPlaceError(""); setPlaceLookup(null); setActivePlace(-1); }} onFocus={() => setSuggestions(true)} onKeyDown={event => {
          if (event.key === "Escape") { ++searchRequest.current; setSuggestions(false); setActivePlace(-1); }
          if (event.key === "ArrowDown" || event.key === "ArrowUp") { event.preventDefault(); setSuggestions(true); setActivePlace(current => event.key === "ArrowDown" ? Math.min(current + 1, suggestedPlaces.length - 1) : Math.max(current - 1, 0)); }
        }} />
        {suggestions && <div className="search-suggestions" id="location-search-options" role="listbox" aria-label="Matching Philippine places" aria-busy={placeLoading}>
          <span>{searchText.trim() ? "EXPLORE A LOCATION" : "POPULAR PLACES"}</span>
          {placeError && <p className="search-place-status is-error" role="status">{placeError}{placeError === "We couldn’t load places. Try again." && <button type="button" onMouseDown={e => e.preventDefault()} onClick={() => { setPlaceError(""); setPlaceRetry(n => n + 1); }}>Try again</button>}</p>}
          {placeLoading && <p className="search-place-status" role="status"><LoaderCircle size={14} className="spin" />Finding cities and barangays…</p>}
          {!searchText.trim() ? popularRentalPlaces("").map(city => <button type="button" role="option" aria-selected={false} key={city.name} onMouseDown={e => e.preventDefault()} onClick={() => void search(city.name)}><MapPin size={16} /><span>{city.name}<small>Philippines</small></span><ArrowRight size={14} /></button>) : suggestedPlaces.map((place, index) => <button type="button" role="option" id={`location-option-${index}`} aria-selected={index === activePlace} key={place.id} onMouseDown={e => e.preventDefault()} onClick={() => void search(place.label, place)}><MapPin size={16} /><span>{place.name}<small>{place.kind === "barangay" ? `Barangay · ${place.city.label}` : `City / municipality · ${place.city.provinceName}`}</small></span><ArrowRight size={14} /></button>)}
          {searchText.trim().length === 1 && <p className="search-place-status">Type at least 2 letters to find a place.</p>}
          {searchText.trim().length >= 2 && !placeLoading && !placeError && placeLookup?.value === searchText && !suggestedPlaces.length && <p className="search-place-status" role="status">No places found. Try adding a city or province.</p>}
          {suggestedPlaces.length === 8 && <p className="search-place-status">Add a city or province for more specific results.</p>}
          <button type="button" role="option" aria-selected={false} onMouseDown={e => e.preventDefault()} onClick={() => void search("")}><Map size={16} /><span>Anywhere in the Philippines</span><ArrowRight size={14} /></button>
        </div>}</div>
        <div className="budget-input"><label htmlFor="budget">Monthly budget</label><select id="budget" value={filters.maxPrice} onChange={e => setFilters(f => ({ ...f, maxPrice: Number(e.target.value) }))}><option value={1000000}>Any budget</option><option value={8000}>Up to ₱8,000</option><option value={15000}>Up to ₱15,000</option><option value={25000}>Up to ₱25,000</option><option value={40000}>Up to ₱40,000</option></select></div><button className="search-submit" type="submit" aria-label="Search rentals"><Search size={19} /><span>Search</span></button></form><button className={`filter-button ${filterCount ? "has-filters" : ""}`} onClick={() => setPanel("filters")}><SlidersHorizontal size={18} />Filters{filterCount > 0 && <span>{filterCount}</span>}</button></div>
      <div className="category-toolbar"><div className="category-tabs" role="group" aria-label="Property type">{PROPERTY_TYPES.map((type, i) => { const Icon = typeIcons[i]; return <button key={type} className={filters.type === type ? "selected" : ""} aria-pressed={filters.type === type} onClick={() => setFilters(f => ({ ...f, type }))}><Icon size={17} />{type === "All homes" ? type : type === "House" ? "Houses" : type === "Bedspace" ? "Bedspaces" : `${type}s`}</button>; })}</div><button className="how-it-works" onClick={() => setPanel("about")}><CircleHelp size={15} />How it works<ArrowRight size={14} /></button></div>
      <main className={`explore-layout ${mobileMap ? "mobile-map-active" : ""}`}><section className="results-pane"><div className="results-heading"><div><h2>{nav === "saved" ? "Saved rentals" : bounds ? "Rentals in this area" : query || "Rentals in the Philippines"}</h2><p><strong>{matches.length} {matches.length === 1 ? "rental" : "rentals"}</strong> {bounds ? "in this map area" : query ? "in this location" : "across the Philippines"}</p></div><label className="sort-select"><ArrowDownUp size={14} /><select aria-label="Sort properties" value={sort} onChange={e => setSort(e.target.value)}><option value="recommended">Recommended</option><option value="low">Price: low to high</option><option value="high">Price: high to low</option><option value="new">Newest first</option></select></label></div>
        <div className="collection-note"><Info size={14} /><span>{showDemo ? "Examples are fictional and cannot be rented." : <><strong>{RELEASE_LABEL}</strong> · Published listings only.</>}</span><button onClick={() => setShowDemo(v => !v)}>{showDemo ? "Hide examples" : "Preview example homes"}</button></div>
        {(bounds || filterCount > 0) && <div className="active-filters">{bounds && <button onClick={resetMapToSearch} aria-label="Clear map area and return to search">Map area<X size={12} /></button>}{filterCount > 0 && <button onClick={() => setFilters(DEFAULT_FILTERS)}>Clear {filterCount} filter{filterCount > 1 ? "s" : ""}<X size={12} /></button>}</div>}
        <div className="results-scroll">{!loaded && !loadError ? <div className="loading-inline" role="status"><LoaderCircle className="spin" />Loading rentals…</div> : matches.length ? <>{placement.sponsored.length>0&&<section className="sponsored-results" aria-label="Sponsored matching rentals"><h3 className="sponsored-results-heading"><Megaphone size={17}/>Sponsored matches</h3><p className="sponsored-results-description">Paid placements that match your search. Sponsorship does not verify a property.</p><div className="property-grid">{placement.sponsored.map(propertyCard)}</div></section>}{placement.organic.length>0&&<>{placement.sponsored.length>0&&<h3 className="organic-results-title">More matching rentals</h3>}<div className="property-grid">{placement.organic.map(propertyCard)}</div></>}</> : nearby.length ? <section className="nearby-results" aria-label="Nearby rentals"><h3>{filterCount ? "No matching rentals" : "No rentals listed"} {bounds ? "in this map area" : `in ${query}`}{filterCount ? "" : " yet"}. Try these nearby.</h3><p>Within {NEARBY_RADIUS_KM} km, nearest first.</p><div className="property-grid">{nearby.map(propertyCard)}</div>{!showDemo && <button className="button secondary" onClick={createListing}>List a place</button>}</section> : <Empty title={nav === "saved" ? "No saved rentals yet" : !showDemo && !filterCount && !bounds ? `No rentals listed${query ? ` in ${query}` : ""} yet` : "No matching rentals"} description={nav === "saved" ? "Tap the heart on a listing to save it here." : !showDemo && !filterCount && !bounds ? "Be among the first to list a place here, or explore rentals in another area." : "Try another area, increase your budget, or remove a filter."} action={<div className="empty-rental-actions"><button className="button primary" onClick={() => { if (nav === "saved") go("explore"); else { setFilters(DEFAULT_FILTERS); setBounds(null); search(""); } }}>{nav === "saved" ? "Browse rentals" : "Browse all rentals"}</button>{nav !== "saved" && !showDemo && <button className="button secondary" onClick={createListing}>List a place</button>}</div>} />}
          {loaded && !loadError && (nav === "saved" ? <SavedHomeAlerts alerts={data.homeAlerts} refresh={async () => { await refresh(); }} notify={notify} /> : !showDemo && <CityHomeAlert city={searchedPlace?.city.label || query} alerts={data.homeAlerts} signedIn={!!data.session} onSignIn={() => setPanel("signin")} refresh={async () => { await refresh(); }} notify={notify} />)}
          <footer className="results-footer"><span>Malapit / Philippines</span><nav aria-label="Website information"><a href="/rentals">Browse by location</a><a href="/guide">How to use</a><a href="/privacy">Privacy</a><a href="/terms">Terms</a><button onClick={() => setPanel("about")}>About Malapit<ArrowRight size={12} /></button></nav></footer>
        </div>
      </section><section ref={mapPanel} className="map-pane" aria-label="Map search"><RentalMap listings={shown} center={center} zoom={zoom} viewRequest={mapViewRequest} selected={selectedHomeId} focusRequest={mapFocusRequest} hovered={hovered} onSelect={focusHome} onReset={resetMapToSearch} onBounds={b => { ++searchRequest.current; setBounds(b); setSuggestions(false); setPlaceLoading(false); setPlaceError(""); setActivePlace(-1); }} />
        {showDemo && <div className="map-demo-label"><Info size={13} />Includes fictional example homes</div>}
        {bounds ? <button type="button" className="map-search-status map-reset-button" onClick={resetMapToSearch} aria-label={`Reset map to ${query || "the Philippines"}`} title={`Return to ${query || "the Philippines"}`}><RefreshCw size={15} /><span>Back to {searchedPlace?.name || query || "the Philippines"}</span></button> : <div className="map-search-status"><MapPin size={15} />Listings update as you move</div>}
        {selectedHome ? <aside className="map-selected-home" aria-label="Selected property" aria-live="polite">
          <img src={selectedHome.photos[0]} alt="" />
          <div>{isSponsored(selectedHome,now)&&<span className="sponsored-detail-label">Sponsored</span>}<strong>{selectedHome.title}</strong><p>{selectedHome.neighborhood}, {selectedHome.city}</p><AvailabilityNote home={selectedHome} now={now} compact /><span>{money(selectedHome.price)} <small>/ month · {selectedHome.priceBasis}</small></span><button className="text-link" onClick={() => openHome(selectedHome)}>View details<ArrowRight size={13} /></button></div>
          <button className="icon-button" aria-label="Clear selected property" onClick={() => { setSelectedHomeId(""); setHovered(""); }}><X size={16} /></button>
        </aside> : <div className="map-caption"><span><MapPin size={20} /></span><div><strong>Find it on the map.</strong><p>Hover a listing to highlight its price. Select it to zoom in.</p></div></div>}
      </section></main>
    </> : nav === "rentals" ? <MyRentals session={data.session} local={data.pilot?.signInProvider === "local"} onSignIn={() => setPanel("signin")} notify={notify} /> : <main className="workspace"><div className="workspace-title"><div><p className="eyebrow">Your account</p><h1>{nav === "promotions" ? "Sponsored listings" : nav === "listings" ? "My listings" : nav === "review" ? "Listing review" : "Rental inquiries"}</h1><p>{nav === "promotions" ? "Optional promotion for your property. Simple fees and clear dates." : nav === "listings" ? "Update your properties, prices, and availability." : nav === "review" ? "Review submissions, request corrections, and handle reports." : "Keep your rental conversations and viewing plans together."}</p></div>{nav === "listings" && <button className="button primary" onClick={createListing}><Plus size={17} />List a place</button>}</div>
      {!loaded ? <div className="loading-inline"><LoaderCircle className="spin" />Loading your space…</div> : !data.session ? <Empty title="Make yourself at home" description="Sign in to manage your listings and conversations." action={<button className="button primary" onClick={() => setPanel("signin")}>Sign in</button>} /> : nav === "promotions" ? <Promotions key={data.session.userId} data={data} refresh={async () => { await refresh(); }} notify={notify}/> : nav === "inbox" ? <Inbox data={data} refresh={async () => { await refresh(); }} notify={notify} /> : nav === "review" ? <Review data={data} busy={busy} action={listingAction} open={openHome} refresh={async () => { await refresh(); }} notify={notify} /> : <>
        <div className="stat-grid"><div><span>Your properties</span><strong>{data.myListings.length}</strong></div><div><span>Visible in search</span><strong>{data.myListings.filter(home => isListingVisible(home, now)).length}</strong></div><div><span>Awaiting review</span><strong>{data.myListings.filter(p => p.status === "pending").length}</strong></div></div>
        <section className={`availability-policy ${reminders.length ? "has-reminders" : ""}`} aria-label="Availability reminders">
          <Bell size={21} /><div><h2>{reminders.length ? `${reminders.length} ${reminders.length === 1 ? "rental needs" : "rentals need"} confirmation` : "Keep your availability up to date"}</h2><p>In-app reminders start after 7 days. Rentals are hidden from search after 14 days without confirmation. Confirm only if the property is still available.</p></div>
        </section>
        {managedHomes.length ? <div className="manage-list">{managedHomes.map(home => <article className="manage-card" key={home.id}>
          <div className="manage-property-row"><button className="manage-photo" onClick={() => openHome(home)}><img src={home.photos[0]} alt={home.title} /></button>
            <div className="manage-info"><span className={`status status-${home.status === "published" && !isListingVisible(home, now) ? "hidden" : home.status}`}>{home.status === "published" && !isListingVisible(home, now) ? "Hidden · confirmation overdue" : statusLabel(home.status)}</span><h3>{home.title}</h3><p><MapPin size={14} />{home.neighborhood}, {home.city}</p><strong>{money(home.price)} <small>/ month</small></strong>{home.reviewNote && <p className="review-note">Reviewer: {home.reviewNote}</p>}<AvailabilityNote home={home} now={now} /></div>
            <div className="manage-actions">{isListingVisible(home,now)&&<button className="button secondary" onClick={()=>{go("promotions");const url=new URL(location.href);url.searchParams.set("listing",home.id);history.replaceState(null,"",url);}}><Megaphone size={15}/>Promote listing</button>}<button className="button secondary" onClick={() => { setEditing(home); setListingForm(true); }}><Pencil size={14} />Edit details</button>{!["rented", "withdrawn"].includes(home.status) && <button disabled={busy} onClick={() => listingAction(home, "withdraw")}>Withdraw listing</button>}{["paused", "rented", "changes_requested", "withdrawn"].includes(home.status) && <button disabled={busy} onClick={() => listingAction(home, "resubmit")}><RefreshCw size={14} />Submit for review</button>}</div>
          </div>
          <OwnerAvailability home={home} now={now} busy={busy} onConfirm={() => listingAction(home, "confirm")} onRent={() => listingAction(home, "rent")} onPause={() => listingAction(home, "pause")} />
        </article>)}</div> : <Empty title="Your first tenant starts with a listing" description="Add your property, place it on the map, and give renters the details they need. Your basic listing is free." action={<button className="button primary" onClick={createListing}><Plus size={17} />List your first place</button>} />}

      </>}
    </main>}
    {currentDetail && <HomeDetail key={currentDetail.id} initialInquiry={initialInquiry} home={currentDetail} now={now} session={data.session} saved={data.savedIds.includes(currentDetail.id)} onSave={() => save(currentDetail)} onClose={closeHome} onSignIn={() => setPanel("signin")} onRefresh={async () => { await refresh(); }} notify={notify} onManage={() => go("listings")} onConversation={id => { go("inbox"); const url = new URL(window.location.href); url.searchParams.set("inquiry", id); window.history.replaceState(null, "", url); }} />}
    {panel === "signin" && <SignIn ready={data.pilot?.signInReady} local={data.pilot?.signInProvider === "local"} onClose={() => setPanel(null)} />}
    {panel === "filters" && <FilterModal filters={filters} onClose={() => setPanel(null)} onApply={f => { setFilters(f); setPanel(null); }} />}
    {panel === "about" && <Modal title="How Malapit works" onClose={() => setPanel(null)}><div className="about-content"><Logo /><p>Malapit means “near.” Find Philippine rentals by location, compare costs, and contact the lister.</p><div><span>01</span><section><h3>Choose an area.</h3><p>Set your location, budget, and property type. Browse the listings beside the map.</p></section></div><div><span>02</span><section><h3>Check the details.</h3><p>See rental prices, move-in costs, amenities, and the property's location.</p></section></div><div><span>03</span><section><h3>Ask about a viewing.</h3><p>Contact the lister about availability. Owners and renters arrange viewings and rental agreements directly.</p></section></div><a className="button primary" href="/guide">Watch the quick guide ↗</a><p className="about-note">Malapit is open for public beta. Published owner listings appear first; you can choose to preview fictional examples. Basic listings and inquiries are free.</p></div></Modal>}
    {listingForm && <ListingForm edit={editing || undefined} pilot={data.pilot} onClose={() => setListingForm(false)} onSubmitted={async () => { await refresh(); setListingForm(false); setEditing(null); go("listings"); notify("Your listing is in the review queue. You can manage it here."); }} />}
    <nav className="mobile-bottom-nav" aria-label="Phone navigation">
      <button className={nav === "explore" && !mobileMap ? "active" : ""} aria-current={nav === "explore" && !mobileMap ? "page" : undefined} onClick={() => { if (nav === "explore") setMobileMap(false); else go("explore"); }}><Compass size={22} /><span>Explore</span></button>
      <button className={browse && mobileMap ? "active" : ""} aria-current={browse && mobileMap ? "page" : undefined} onClick={() => { if (!browse) go("explore"); setMobileMap(true); }}><Map size={22} /><span>Map</span></button>
      <button className={nav === "saved" && !mobileMap ? "active" : ""} aria-current={nav === "saved" && !mobileMap ? "page" : undefined} onClick={() => { if (nav === "saved") setMobileMap(false); else go("saved"); }}><Heart size={22} /><span>Saved</span>{data.savedIds.length > 0 && <small>{data.savedIds.length}</small>}</button>
      <button className={nav === "inbox" ? "active" : ""} aria-current={nav === "inbox" ? "page" : undefined} onClick={() => go("inbox")}><MessageCircle size={22} /><span>Inquiries</span></button>
      <button className={nav === "rentals" ? "active" : ""} aria-current={nav === "rentals" ? "page" : undefined} onClick={() => go("rentals")}><House size={22} /><span>My Rentals</span></button>
    </nav>
    {toast && <div className={`toast ${toast.error ? "toast-error" : ""}`} role="status">{toast.error ? <Info size={18} /> : <CheckCircle2 size={18} />}<span>{toast.message}</span><button aria-label="Dismiss notification" onClick={() => setToast(null)}><X size={15} /></button></div>}
  </div>;
}

function PropertyCard({ home, now, selected, saved, onSave, onLocate, onOpen, onHover }: { home: Listing; now: number; selected: boolean; saved: boolean; onSave: () => void; onLocate: () => void; onOpen: () => void; onHover: (v: boolean) => void }) {
  const [photo, setPhoto] = useState(0);
  return <article className={`property-card ${selected ? "is-selected" : ""}`} data-listing-id={home.id}
    onMouseEnter={() => onHover(true)} onMouseLeave={() => onHover(false)}
    onFocusCapture={() => onHover(true)} onBlurCapture={e => { if (!e.currentTarget.contains(e.relatedTarget as Node | null)) onHover(false); }}>
    <div className="card-image">
      <button className="image-open" onClick={onLocate} aria-label={`Show ${home.title} on map`} aria-pressed={selected}><img src={home.photos[photo]} alt={home.title} loading="lazy" /></button>
      <span className={`card-badge ${home.isDemo ? "sample-badge" : isSponsored(home,now) ? "sponsored-badge" : ""}`}>{home.isDemo ? "Example home" : isSponsored(home,now) ? "Sponsored" : <><span className="tiny-dot" />{home.role}</>}</span>
      <button className={`save-button ${saved ? "saved" : ""}`} aria-label={`${saved ? "Unsave" : "Save"} ${home.title}`} aria-pressed={saved} onClick={onSave}><Heart size={18} fill={saved ? "currentColor" : "none"} /></button>
      {home.photos.length > 1 && <><button className="card-photo-arrow previous" aria-label={`Previous photo of ${home.title}`} onClick={() => setPhoto(p => (p + home.photos.length - 1) % home.photos.length)}><ChevronLeft size={16} /></button><button className="card-photo-arrow next" aria-label={`Next photo of ${home.title}`} onClick={() => setPhoto(p => (p + 1) % home.photos.length)}><ChevronRight size={16} /></button><span className="card-photo-count">{photo + 1} / {home.photos.length}</span></>}
    </div>
    <button className="card-info" onClick={onLocate} aria-label={`Locate ${home.title} on the map`} aria-pressed={selected}>
      <div className="card-price"><strong>{money(home.price)}</strong><span>/ month</span><small>{home.priceBasis}</small></div>
      <div className="card-title-row"><span className="card-type">{home.type}</span><span className="card-open-icon"><MapPin size={15} /></span></div>
      <h3>{home.title}</h3><p className="card-location"><MapPin size={13} />{home.neighborhood}, {home.city}</p>
      <div className="card-specs"><span><BedDouble size={15} />{home.bedrooms === 0 ? "Studio" : `${home.bedrooms} bed`}</span><span><Bath size={15} />{home.bathrooms} bath</span>{home.area != null && home.area > 0 && <span><Maximize size={13} />{home.area} m²</span>}</div>
      <AvailabilityNote home={home} now={now} />
      <div className="card-features">{home.amenities.filter(a => ["Furnished", "Pet friendly", "Parking", "Wi-Fi"].includes(a)).slice(0, 2).map(a => <span key={a}>{a}</span>)}</div>
    </button>
    <div className="card-actions"><button className="card-map-link" onClick={onLocate} aria-label={`Center map on ${home.title}`} aria-pressed={selected}><MapPin size={12} />{selected ? "Selected on map" : "Show on map"}</button><a className="card-details-link" href={home.isDemo ? `/?home=${encodeURIComponent(home.id)}` : rentalPath(home)} onClick={e => { if (e.button === 0 && !e.metaKey && !e.ctrlKey && !e.shiftKey && !e.altKey) { e.preventDefault(); onOpen(); } }} aria-label={`View details for ${home.title}`}>View details<ArrowRight size={13} /></a></div>
  </article>;
}

function FilterModal({ filters, onApply, onClose }: { filters: Filters; onApply: (f: Filters) => void; onClose: () => void }) {
  const [draft, setDraft] = useState(filters);
  return <Modal title="Filter rentals" onClose={onClose}><div className="filter-content"><section><h3>Monthly budget</h3><p>Rental prices in Philippine pesos.</p><label className="field"><span>Maximum monthly rent</span><select value={draft.maxPrice} onChange={e => setDraft(p => ({ ...p, maxPrice: Number(e.target.value) }))}><option value={1000000}>Any budget</option>{[5000, 8000, 10000, 15000, 20000, 25000, 40000, 60000].map(n => <option key={n} value={n}>Up to {money(n)}</option>)}</select></label></section><section><h3>Kind of home</h3><div className="amenity-options">{PROPERTY_TYPES.map(t => <button key={t} className={draft.type === t ? "selected" : ""} onClick={() => setDraft(p => ({ ...p, type: t }))}>{t}</button>)}</div></section><section><h3>Bedrooms</h3><div className="amenity-options">{[-1, 0, 1, 2, 3].map(n => <button className={draft.beds === n ? "selected" : ""} key={n} onClick={() => setDraft(p => ({ ...p, beds: n }))}>{n === -1 ? "Any" : n === 0 ? "Studio" : `${n}+`}</button>)}</div></section><section><h3>The essentials</h3><div className="filter-checks">{AMENITIES.map(a => <label className="check-row" key={a}><input type="checkbox" checked={draft.amenities.includes(a)} onChange={() => setDraft(p => ({ ...p, amenities: p.amenities.includes(a) ? p.amenities.filter(v => v !== a) : [...p.amenities, a] }))} /><span>{a}</span></label>)}</div></section><section><label className="field"><span>Available by your move-in date</span><input type="date" value={draft.moveIn} onChange={e => setDraft(p => ({ ...p, moveIn: e.target.value }))} /></label></section><div className="filter-actions"><button className="text-button" onClick={() => setDraft(DEFAULT_FILTERS)}>Reset all</button><button className="button primary" onClick={() => onApply(draft)}>Show matching homes<ArrowRight size={16} /></button></div></div></Modal>;
}


function Review({ data, action, busy, open, refresh, notify }: { data: AppData; action: (h: Listing, a: string, r?: string) => Promise<void>; busy: boolean; open: (h: Listing) => void; refresh: () => Promise<void>; notify: (s: string, e?: boolean) => void }) {
  const [notes, setNotes] = useState<Record<string, string>>({}), [checked, setChecked] = useState<string[]>([]);
  if (!data.session?.isAdmin) return <Empty title="Reviewer access required" description="This area is available to the site's administrator." />;
  const pending = data.reviewListings.filter(p => p.status === "pending"), flags = data.reports.filter(r => r.status === "open");
  return <>{data.pilot?.usage && <section className="pilot-summary" aria-label="Launch capacity"><div><span className="eyebrow">LAUNCH CAPACITY</span><h2>{data.pilot.usage.properties} of {PILOT_LIMITS.properties} property places used</h2><p>{data.pilot.usage.photos} of {PILOT_LIMITS.storedPhotos} photos · {(data.pilot.usage.bytes / 1024 / 1024).toFixed(1)} of {PILOT_LIMITS.storageBytes / 1024 / 1024} MB reserved</p>{data.pilot.usage.pendingPhotos > 0 && <p>{data.pilot.usage.pendingPhotos} uploads need checking. Their storage stays reserved until they are resolved.</p>}</div><p>Listings wait for your approval. Uploads pause when the launch limits are reached. These counts cover Malapit’s photo bucket, not other services or account billing.</p></section>}<div className="stat-grid"><div><span>Awaiting review</span><strong>{pending.length}</strong></div><div><span>CHANGES REQUESTED</span><strong>{data.reviewListings.length - pending.length}</strong></div><div><span>OPEN REPORTS</span><strong>{flags.length}</strong></div></div><h2 className="workspace-section-title">Property submissions</h2>{data.reviewListings.length ? <div className="review-list">{data.reviewListings.map(home => <article className="review-card" key={home.id}><div className="review-property"><img src={home.photos[0]} alt={home.title} /><div><span className={`status status-${home.status}`}>{statusLabel(home.status)}</span><h3>{home.title}</h3><p>{home.address}</p><p>{home.ownerName} · {home.role}</p><strong>{money(home.price)} / month</strong><button className="text-link" onClick={() => open(home)}>Review all details<ArrowRight size={14} /></button></div></div>{home.status === "pending" ? <><label className="check-row review-check"><input type="checkbox" checked={checked.includes(home.id)} onChange={() => setChecked(p => p.includes(home.id) ? p.filter(id => id !== home.id) : [...p, home.id])} /><span>I have checked the lister's authority, location, photos, and price details.</span></label><label className="field"><span>Correction note, if needed</span><input value={notes[home.id] || ""} onChange={e => setNotes(p => ({ ...p, [home.id]: e.target.value }))} placeholder="Explain what the lister needs to change." maxLength={500} /></label><div className="review-actions"><button className="button secondary" disabled={busy} onClick={() => action(home, "withdraw")}>Withdraw listing</button><button className="button secondary" disabled={busy} onClick={() => action(home, "reject", notes[home.id])}>Request changes</button><button className="button primary" disabled={busy || !checked.includes(home.id)} onClick={() => action(home, "approve")}><Check size={16} />Approve listing</button></div></> : <p className="review-note">Waiting for the lister to update and resubmit. {home.reviewNote}<button className="text-link" disabled={busy} onClick={() => action(home, "withdraw")}>Withdraw listing</button></p>}</article>)}</div> : <Empty title="The queue is looking good" description="New property submissions will appear here for review." />}<h2 className="workspace-section-title">Listing reports</h2>{flags.length ? <div className="report-list">{flags.map(flag => <article className="report-card" key={flag.id}><div><span className="eyebrow">{flag.listingId.startsWith("demo-") ? "DEMO LISTING REPORT" : "LISTING REPORT"}</span><p>{flag.reason}</p><small>Listing: {flag.listingId}</small></div><button className="button secondary" onClick={async () => { try { await api("/api/reports", { id: flag.id }, "PATCH"); await refresh(); notify("Report marked as resolved."); } catch (e) { notify(e instanceof Error ? e.message : "Please try again.", true); } }}>Mark resolved<Check size={15} /></button></article>)}</div> : <p className="muted-text">No open reports.</p>}</>;
}
