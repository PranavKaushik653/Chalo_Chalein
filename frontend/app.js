/**
 * CHALO CHALEIN - Core Frontend Application
 * Ultra-minimal two-sided marketplace for Travellers and Organisers.
 * Features:
 *  - Light (Off-White) & Dark Theme system
 *  - Seamless integration with Spring Boot Web Backend (port 8080) & AI Agent (port 8081)
 *  - Automatic offline / local-storage fallback with instant status probing
 *  - Concurrency 10-min seat locks, attendee roster, and dynamic itinerary builder
 */

// ==========================================
// 1. BACKEND API CLIENT (CHALO API)
// ==========================================

const ChaloAPI = {
  webBaseUrl: window.CHALO_WEB_API || "http://localhost:8080",
  agentBaseUrl: window.CHALO_AGENT_API || "http://localhost:8081",
  isOnline: false,

  async probeBackend() {
    try {
      const controller = new AbortController();
      const timeoutId = setTimeout(() => controller.abort(), 2000);
      const res = await fetch(`${this.webBaseUrl}/api/trips?size=1`, {
        signal: controller.signal
      });
      clearTimeout(timeoutId);
      this.isOnline = res.ok;
    } catch (e) {
      this.isOnline = false;
    }
    this.updateStatusIndicator();
    return this.isOnline;
  },

  updateStatusIndicator() {
    const el = document.getElementById("backendStatusIndicator");
    const textEl = document.getElementById("backendStatusText");
    if (!el || !textEl) return;
    if (this.isOnline) {
      el.classList.remove("offline");
      el.title = "Connected to Spring Boot Web Backend at " + this.webBaseUrl;
      textEl.textContent = "Backend Live";
    } else {
      el.classList.add("offline");
      el.title = "Local Demo Mode (Web backend at port 8080 not detected, using local storage)";
      textEl.textContent = "Demo Mode";
    }
  },

  getHeaders(userId) {
    const headers = {
      "Content-Type": "application/json"
    };
    if (userId) {
      headers["X-User-Id"] = userId;
    }
    return headers;
  },

  // Trips Endpoints
  async getTrips(filters = {}) {
    if (!this.isOnline) return null;
    try {
      const params = new URLSearchParams();
      if (filters.q) params.set("q", filters.q);
      if (filters.category && filters.category !== "ALL") params.set("category", filters.category);
      if (filters.maxPrice && filters.maxPrice !== "ALL") params.set("maxPrice", filters.maxPrice);
      if (filters.sort) params.set("sort", filters.sort);
      params.set("size", "24");

      const res = await fetch(`${this.webBaseUrl}/api/trips?${params.toString()}`);
      if (!res.ok) throw new Error("Failed to fetch trips");
      const data = await res.json();
      return data.items || data;
    } catch (e) {
      console.warn("[API] getTrips failed, falling back to local:", e);
      return null;
    }
  },

  async getTripDetail(slug) {
    if (!this.isOnline) return null;
    try {
      const res = await fetch(`${this.webBaseUrl}/api/trips/${slug}`);
      if (!res.ok) throw new Error("Failed to fetch trip detail");
      return await res.json();
    } catch (e) {
      console.warn("[API] getTripDetail failed:", e);
      return null;
    }
  },

  async createTrip(userId, tripRequest) {
    if (!this.isOnline) return null;
    try {
      const res = await fetch(`${this.webBaseUrl}/api/trips`, {
        method: "POST",
        headers: this.getHeaders(userId),
        body: JSON.stringify(tripRequest)
      });
      if (!res.ok) throw new Error("Create trip failed: " + res.status);
      return await res.json();
    } catch (e) {
      console.warn("[API] createTrip failed:", e);
      return null;
    }
  },

  async getMyTrips(userId) {
    if (!this.isOnline) return null;
    try {
      const res = await fetch(`${this.webBaseUrl}/api/trips/mine`, {
        headers: this.getHeaders(userId)
      });
      if (!res.ok) throw new Error("Fetch own trips failed");
      return await res.json();
    } catch (e) {
      console.warn("[API] getMyTrips failed:", e);
      return null;
    }
  },

  async submitTrip(userId, tripId) {
    if (!this.isOnline) return null;
    try {
      const res = await fetch(`${this.webBaseUrl}/api/trips/${tripId}/submit`, {
        method: "POST",
        headers: this.getHeaders(userId)
      });
      return res.ok;
    } catch (e) {
      return false;
    }
  },

  async getRoster(userId, tripId) {
    if (!this.isOnline) return null;
    try {
      const res = await fetch(`${this.webBaseUrl}/api/trips/${tripId}/roster`, {
        headers: this.getHeaders(userId)
      });
      if (!res.ok) throw new Error("Fetch roster failed");
      return await res.json();
    } catch (e) {
      return null;
    }
  },

  // Bookings Endpoints
  async createBookingHold(userId, holdRequest) {
    if (!this.isOnline) return null;
    try {
      const idempotencyKey = (window.crypto && crypto.randomUUID) ? crypto.randomUUID() : "CC-HOLD-" + Date.now();
      const res = await fetch(`${this.webBaseUrl}/api/bookings/hold`, {
        method: "POST",
        headers: {
          ...this.getHeaders(userId),
          "Idempotency-Key": idempotencyKey
        },
        body: JSON.stringify(holdRequest)
      });
      if (!res.ok) throw new Error("Booking hold failed: " + res.status);
      return await res.json();
    } catch (e) {
      console.warn("[API] createBookingHold failed:", e);
      return null;
    }
  },

  async getMyBookings(userId) {
    if (!this.isOnline) return null;
    try {
      const res = await fetch(`${this.webBaseUrl}/api/bookings/mine`, {
        headers: this.getHeaders(userId)
      });
      if (!res.ok) throw new Error("Fetch bookings failed");
      return await res.json();
    } catch (e) {
      return null;
    }
  },

  async releaseHold(userId, ref) {
    if (!this.isOnline) return null;
    try {
      const res = await fetch(`${this.webBaseUrl}/api/bookings/${ref}/release`, {
        method: "POST",
        headers: this.getHeaders(userId)
      });
      return res.ok;
    } catch (e) {
      return false;
    }
  },

  // Auth & Organiser Endpoints
  async register(data) {
    if (!this.isOnline) return null;
    try {
      const res = await fetch(`${this.webBaseUrl}/api/auth/register`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(data)
      });
      return res.ok ? await res.json() : null;
    } catch (e) {
      return null;
    }
  },

  async login(email, password) {
    if (!this.isOnline) return null;
    try {
      const res = await fetch(`${this.webBaseUrl}/api/auth/login`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email, password })
      });
      return res.ok ? await res.json() : null;
    } catch (e) {
      return null;
    }
  },

  async applyOrganizer(userId, data) {
    if (!this.isOnline) return null;
    try {
      const res = await fetch(`${this.webBaseUrl}/api/organizer/apply`, {
        method: "POST",
        headers: this.getHeaders(userId),
        body: JSON.stringify(data)
      });
      return res.ok;
    } catch (e) {
      return false;
    }
  }
};

// ==========================================
// 2. INITIAL MOCK TRIPS & DATA REPOSITORY
// ==========================================

const INITIAL_TRIPS = [
  {
    id: "trip-spiti-winter",
    slug: "spiti-valley-winter-expedition",
    title: "Spiti Valley Winter Whiteout: Frozen Waterfalls & Key Monastery",
    destination: "Spiti Valley, Himachal Pradesh",
    category: "High Altitude Trek",
    departureCity: "Chandigarh",
    startDate: "2026-12-05",
    endDate: "2026-12-12",
    days: 8,
    totalSeats: 14,
    seatsLeft: 4,
    seatsHeld: 1,
    seatsBooked: 9,
    priceInr: 18999,
    tokenInr: 1999,
    status: "PUBLISHED",
    organizer: "Himalayan Nomads",
    organizerRating: 4.9,
    organizerReviews: 42,
    coverImageUrl: "https://images.unsplash.com/photo-1506744038136-46273834b3fb?auto=format&fit=crop&w=1000&q=80",
    description: "Conquer white winter in the trans-Himalayan middle land. Ride in heated 4x4 rugged Scorpios across frozen passes, explore 1000-year-old Key Monastery, visit frozen Dhankar lake, and stay in village homestays heated by traditional Bukharis.",
    inclusions: [
      "4x4 Winter Vehicle & Expert Snow Pilot",
      "Heated Village Homestays with Bukharis",
      "All Meals (Breakfast & Dinner)",
      "Oxygen Cylinders & First Aid Box",
      "100% Escrow Protection"
    ],
    itinerary: [
      { dayNumber: 1, title: "Shimla to Kalpa", details: "Drive along the roaring Sutlej river with sunset views of sacred Kinnaur Kailash." },
      { dayNumber: 2, title: "Kalpa to Kaza via Gue Mummy", details: "Crossing frozen Nako lake and visiting the preserved 500-year-old monk mummy." },
      { dayNumber: 3, title: "Key Monastery & Kibber Wildlife", details: "Spot Himalayan blue sheep and snow leopards near highest inhabited village." },
      { dayNumber: 4, title: "World's Highest Post Office Hikkim", details: "Send postcards from Hikkim (14,567 ft) and search for prehistoric marine fossils in Langza." },
      { dayNumber: 5, title: "Chicham Bridge & Frozen Falls", details: "Cross Asia's highest gorge suspension bridge and return to Chandigarh." }
    ]
  },
  {
    id: "trip-meghalaya-roots",
    slug: "meghalaya-living-roots-and-caves",
    title: "Living Root Bridges & Dawki Crystal Waters: Meghalaya Backpacking",
    destination: "Cherrapunji & Shnongpdeng, Meghalaya",
    category: "Backpacking & Culture",
    departureCity: "Guwahati",
    startDate: "2026-12-10",
    endDate: "2026-12-15",
    days: 6,
    totalSeats: 16,
    seatsLeft: 7,
    seatsHeld: 0,
    seatsBooked: 9,
    priceInr: 12499,
    tokenInr: 1499,
    status: "PUBLISHED",
    organizer: "East Explorers",
    organizerRating: 4.8,
    organizerReviews: 29,
    coverImageUrl: "https://images.unsplash.com/photo-1544735716-392fe2489ffa?auto=format&fit=crop&w=1000&q=80",
    description: "Hike 3,500 stone stairs down into lush rainforest to witness the Double Decker Living Root Bridge, camp on the transparent waters of Umngot River at Dawki, and cliff jump into natural blue lagoons.",
    inclusions: [
      "Tempo Traveller Transfers from Guwahati",
      "Khasi Village Homestays & River Tents",
      "Guided Nongriat Trek & Local Porter",
      "Kayaking & Cliff Jump Life Jackets",
      "Escrow Safeguard"
    ],
    itinerary: [
      { dayNumber: 1, title: "Guwahati to Shillong", details: "Stop at tranquil Umiam Lake and experience evening Police Bazaar cafe music." },
      { dayNumber: 2, title: "Sohra & Three-Tier Falls", details: "Hike to Wei Sawdong three-tier turquoise pools and Nohkalikai falls." },
      { dayNumber: 3, title: "Double Decker Root Bridge Hike", details: "Descend 3,500 stairs into the sacred jungle to see root bridges and swim in Rainbow Falls lagoon." },
      { dayNumber: 4, title: "Dawki & Shnongpdeng River Camping", details: "Transparent boat rides, riverside campfire, and stargazing." },
      { dayNumber: 5, title: "Krang Shuri Plunge & Return", details: "Morning swim in Krang Shuri and scenic transfer to Guwahati." }
    ]
  },
  {
    id: "trip-kasol-kheerganga",
    slug: "kasol-kheerganga-tosh-parvati",
    title: "Kasol, Kheerganga & Tosh: Parvati Valley Stargazing & Hot Springs",
    destination: "Parvati Valley, Himachal Pradesh",
    category: "High Altitude Trek",
    departureCity: "Delhi",
    startDate: "2026-11-28",
    endDate: "2026-12-02",
    days: 5,
    totalSeats: 18,
    seatsLeft: 2,
    seatsHeld: 1,
    seatsBooked: 15,
    priceInr: 6999,
    tokenInr: 999,
    status: "PUBLISHED",
    organizer: "WanderOn Community",
    organizerRating: 4.9,
    organizerReviews: 110,
    coverImageUrl: "https://images.unsplash.com/photo-1464822759023-fed622ff2c3b?auto=format&fit=crop&w=1000&q=80",
    description: "Relax in Parvati Valley's iconic riverside cafes, trek through fragrant deodar forests to Kheerganga natural sulfur hot springs, and sleep under millions of Himalayan stars in alpine dome camps.",
    inclusions: [
      "Delhi to Kasol Roundtrip AC Volvo Bus",
      "Dome Tents in Kheerganga & Tosh Homestay",
      "Hot Spring Dip & Guided Trekking",
      "Campfire Acoustic Nights & 4 Meals",
      "100% Escrow Protection"
    ],
    itinerary: [
      { dayNumber: 1, title: "Overnight Volvo from Delhi", details: "Meet the community batch at Majnu Ka Tila and depart for Himachal." },
      { dayNumber: 2, title: "Arrive in Kasol & Chalal Hike", details: "Riverside stroll, cafe hopping, and local Israeli food tasting." },
      { dayNumber: 3, title: "Barshaini to Kheerganga Trek", details: "12 km pine forest trek to the natural hot springs on the ridge." },
      { dayNumber: 4, title: "Descend to Tosh Village", details: "Soak in sunrise over snow peaks, descent to Tosh for traditional village dinner." },
      { dayNumber: 5, title: "Manikaran Sahib & Return", details: "Visit historical hot water Gurudwara and evening bus back to Delhi." }
    ]
  },
  {
    id: "trip-kerala-backwaters",
    slug: "kerala-cliff-surfing-and-backwaters",
    title: "Kerala Coastline & Varkala Cliff: Surf, Kayak & Alleppey Backwaters",
    destination: "Varkala & Alleppey, Kerala",
    category: "Beach & Chill",
    departureCity: "Kochi",
    startDate: "2026-12-14",
    endDate: "2026-12-19",
    days: 6,
    totalSeats: 12,
    seatsLeft: 5,
    seatsHeld: 0,
    seatsBooked: 7,
    priceInr: 14500,
    tokenInr: 1500,
    status: "PUBLISHED",
    organizer: "Coastal Nomads",
    organizerRating: 4.8,
    organizerReviews: 34,
    coverImageUrl: "https://images.unsplash.com/photo-1602216056096-3b40cc0c9944?auto=format&fit=crop&w=1000&q=80",
    description: "Watch red laterite cliffs plunge into the Arabian Sea in Varkala. Learn beginner surfing, kayak through hidden canals in Alleppey backwaters, and indulge in authentic Malabar coastal cuisine.",
    inclusions: [
      "AC Vehicle Transfers across Kochi, Varkala & Alleppey",
      "Cliffside Resort with Infinity Pool & Houseboat Stay",
      "2-Hour Beginner Surf Lesson with Instructor",
      "Sunrise Canoe Safari in Quiet Mangroves",
      "Escrow Safeguard"
    ],
    itinerary: [
      { dayNumber: 1, title: "Kochi to Varkala Cliff", details: "Scenic coastal drive, check-in to cliffside resort and sunset yoga." },
      { dayNumber: 2, title: "Surf Morning & Black Sand Beach", details: "Morning surf session with certified coach and exploring secluded Odayam beach." },
      { dayNumber: 3, title: "Jatayu Earth Center & Munroe Island", details: "Visit world's largest bird sculpture and backwater canoe cruise." },
      { dayNumber: 4, title: "Alleppey Houseboat Night", details: "Board traditional wooden Kettuvallam houseboat for freshly caught Karimeen dinner." },
      { dayNumber: 5, title: "Fort Kochi Heritage & Return", details: "Chinese fishing nets, spice market walk, and drop at Kochi airport." }
    ]
  },
  {
    id: "trip-ladakh-chadar",
    slug: "ladakh-chadar-frozen-river-trek",
    title: "Zanskar Chadar Expedition: Trekking Over a Frozen Himalayan River",
    destination: "Leh & Zanskar Gorge, Ladakh",
    category: "High Altitude Trek",
    departureCity: "Leh",
    startDate: "2027-01-15",
    endDate: "2027-01-23",
    days: 9,
    totalSeats: 10,
    seatsLeft: 3,
    seatsHeld: 0,
    seatsBooked: 7,
    priceInr: 34999,
    tokenInr: 3999,
    status: "PUBLISHED",
    organizer: "Himalayan Nomads",
    organizerRating: 4.9,
    organizerReviews: 42,
    coverImageUrl: "https://images.unsplash.com/photo-1581793745862-99fde7fa73d2?auto=format&fit=crop&w=1000&q=80",
    description: "The ultimate winter extreme bucket-list adventure. Walk on sheets of glass-like ice over the frozen Zanskar river in temperatures dipping to -25°C, with expert Zanskari native ice guides.",
    inclusions: [
      "Central Heated Hotel in Leh for Acclimatization",
      "Sub-Zero Alpine Tents, Matts & -20°C Sleeping Bags",
      "Native Zanskari Porters, Sledges & High Altitude Cook",
      "Complete Medical Check, Oxygen Kit & Hyperbaric Bag",
      "100% Escrow Protection"
    ],
    itinerary: [
      { dayNumber: 1, title: "Fly to Leh & Acclimatize", details: "Mandatory 48-hour rest at 11,500 ft in warm Leh hotel." },
      { dayNumber: 2, title: "Medical Clearance at SNM Hospital", details: "Mandatory government oxygen level and blood pressure checkup." },
      { dayNumber: 3, title: "Drive to Shingra Koma & First Step on Ice", details: "Learn the Chadar penguin walk on river ice." },
      { dayNumber: 4, title: "Trek to Tibb Cave", details: "Gorge narrows with dramatic frozen waterfalls shining like giant crystals." },
      { dayNumber: 5, title: "The Great Naerak Frozen Waterfall", details: "Reach the iconic 50-foot frozen blue waterfall monument and return trek." }
    ]
  },
  {
    id: "trip-jaisalmer-desert",
    slug: "jaisalmer-sam-dunes-stargazing",
    title: "Thar Desert 4x4 Dune Bashing & Stargazing: Jaisalmer Getaway",
    destination: "Jaisalmer, Rajasthan",
    category: "Road Trip",
    departureCity: "Jodhpur",
    startDate: "2026-12-23",
    endDate: "2026-12-26",
    days: 4,
    totalSeats: 20,
    seatsLeft: 8,
    seatsHeld: 0,
    seatsBooked: 12,
    priceInr: 8499,
    tokenInr: 999,
    status: "PUBLISHED",
    organizer: "Desert Drifters",
    organizerRating: 4.7,
    organizerReviews: 22,
    coverImageUrl: "https://images.unsplash.com/photo-1509316975850-ff9c5deb0cd9?auto=format&fit=crop&w=1000&q=80",
    description: "Experience the golden city, camp in luxury Swiss tents amidst Thar desert sand dunes, ride 4x4 open Gypsy vehicles over shifting sands, and sleep under desert shooting stars with folk music.",
    inclusions: [
      "AC Tempo Traveller Transfers from Jodhpur",
      "Swiss Tents with Attached Bath at Sam Sand Dunes",
      "Camel Safari & High-Speed 4x4 Dune Bashing",
      "Rajasthani Buffet & Kalbeliya Folk Dance Night",
      "Escrow Safeguard"
    ],
    itinerary: [
      { dayNumber: 1, title: "Jodhpur to Golden City", details: "Explore Jaisalmer Fort (Sonar Qila) and Patwon Ki Haveli." },
      { dayNumber: 2, title: "Sam Sand Dunes & 4x4 Bashing", details: "Adrenaline dune rides, sunset camel safari, and bonfire night." },
      { dayNumber: 3, title: "Abandoned Kuldhara Ghost Village", details: "Visit the enigmatic curse village and desert oasis." },
      { dayNumber: 4, title: "Drop to Jodhpur Railway/Airport", details: "Souvenir shopping and return transfers." }
    ]
  }
];

// ==========================================
// 3. APPLICATION STATE
// ==========================================

const State = {
  theme: "light",
  activeRole: "traveller", // 'traveller' | 'organiser'
  activeView: "explore",   // 'explore' | 'how-it-works' | 'dashboard'
  currentUser: {
    id: "3fa85f64-5717-4562-b3fc-2c963f66afa6",
    fullName: "Aarav Sharma",
    email: "aarav@chalochalein.com",
    role: "TRAVELLER",
    phone: "+919876543210"
  },
  trips: [],
  bookings: [],
  attendeesMap: {},
  filters: {
    q: "",
    category: "ALL",
    maxPrice: "ALL",
    sort: "date_asc"
  },
  selectedTripForBooking: null,
  activeHoldTimerId: null,
  holdTimeRemainingSeconds: 600,

  init() {
    // Theme setup
    const savedTheme = localStorage.getItem("chalo_theme");
    if (savedTheme) {
      this.theme = savedTheme;
    } else if (window.matchMedia && window.matchMedia("(prefers-color-scheme: dark)").matches) {
      this.theme = "dark";
    }
    this.applyTheme();

    // User setup
    const savedUser = localStorage.getItem("chalo_user");
    if (savedUser) {
      try { this.currentUser = JSON.parse(savedUser); } catch (e) {}
    }

    // Role setup
    const savedRole = localStorage.getItem("chalo_role");
    if (savedRole && (savedRole === "traveller" || savedRole === "organiser")) {
      this.activeRole = savedRole;
    }

    // Trips setup
    const savedTrips = localStorage.getItem("chalo_trips");
    if (savedTrips) {
      try { this.trips = JSON.parse(savedTrips); } catch (e) { this.trips = INITIAL_TRIPS; }
    } else {
      this.trips = INITIAL_TRIPS;
      this.saveTrips();
    }

    // Bookings setup
    const savedBookings = localStorage.getItem("chalo_bookings");
    if (savedBookings) {
      try { this.bookings = JSON.parse(savedBookings); } catch (e) { this.bookings = []; }
    } else {
      this.bookings = [
        {
          bookingRef: "CC4A8F9B",
          tripSlug: "spiti-valley-winter-expedition",
          tripTitle: "Spiti Valley Winter Whiteout: Frozen Waterfalls",
          destination: "Spiti Valley, Himachal Pradesh",
          startDate: "2026-12-05",
          seats: 1,
          totalInr: 18999,
          tokenInr: 1999,
          balanceInr: 17000,
          status: "TOKEN_PAID",
          createdDate: "2026-11-16",
          attendees: [
            {
              fullName: "Aarav Sharma",
              phone: "+919876543210",
              email: "aarav@chalochalein.com",
              emergencyContactName: "Rajesh Sharma",
              emergencyContactPhone: "+919811122233"
            }
          ]
        }
      ];
      this.saveBookings();
    }
  },

  applyTheme() {
    document.documentElement.setAttribute("data-theme", this.theme);
    localStorage.setItem("chalo_theme", this.theme);
    const sunIcon = document.getElementById("themeIconSun");
    const moonIcon = document.getElementById("themeIconMoon");
    if (sunIcon && moonIcon) {
      if (this.theme === "dark") {
        sunIcon.style.display = "none";
        moonIcon.style.display = "block";
      } else {
        sunIcon.style.display = "block";
        moonIcon.style.display = "none";
      }
    }
  },

  toggleTheme() {
    this.theme = this.theme === "light" ? "dark" : "light";
    this.applyTheme();
    showToast(`Switched to ${this.theme === "dark" ? "Dark" : "Off-White Light"} theme`);
  },

  saveTrips() {
    localStorage.setItem("chalo_trips", JSON.stringify(this.trips));
  },

  saveBookings() {
    localStorage.setItem("chalo_bookings", JSON.stringify(this.bookings));
  },

  saveUser() {
    localStorage.setItem("chalo_user", JSON.stringify(this.currentUser));
  }
};

// ==========================================
// 4. UI CONTROLLER & RENDERING
// ==========================================

const UI = {
  init() {
    this.bindEvents();
    this.syncUserInterface();
    this.renderTrips();
    this.renderDashboard();

    // Probe web backend in background
    ChaloAPI.probeBackend().then(online => {
      if (online) {
        ChaloAPI.getTrips().then(items => {
          if (items && items.length > 0) {
            // merge or sync
            console.log("[Backend] Loaded live trips from Spring Boot:", items.length);
          }
        });
      }
    });
  },

  bindEvents() {
    // Theme toggle
    const themeBtn = document.getElementById("themeToggleBtn");
    if (themeBtn) themeBtn.addEventListener("click", () => State.toggleTheme());

    // Logo click -> go to explore
    const logoBtn = document.getElementById("brandLogoBtn");
    if (logoBtn) {
      logoBtn.addEventListener("click", (e) => {
        e.preventDefault();
        this.switchView("explore");
      });
    }

    // Role switcher pills
    const btnRoleTraveller = document.getElementById("btnRoleTraveller");
    const btnRoleOrganiser = document.getElementById("btnRoleOrganiser");
    if (btnRoleTraveller && btnRoleOrganiser) {
      btnRoleTraveller.addEventListener("click", () => this.switchRole("traveller"));
      btnRoleOrganiser.addEventListener("click", () => this.switchRole("organiser"));
    }

    // Navigation buttons
    document.querySelectorAll(".site-nav .nav-item").forEach(btn => {
      btn.addEventListener("click", (e) => {
        const view = e.currentTarget.getAttribute("data-view");
        this.switchView(view);
      });
    });

    // Footer nav links
    document.querySelectorAll(".footer-nav").forEach(link => {
      link.addEventListener("click", (e) => {
        e.preventDefault();
        const view = e.currentTarget.getAttribute("data-view");
        this.switchView(view);
        window.scrollTo({ top: 0, behavior: "smooth" });
      });
    });

    const footerHost = document.getElementById("footerHostBatchLink");
    if (footerHost) {
      footerHost.addEventListener("click", (e) => {
        e.preventDefault();
        this.switchRole("organiser");
        this.switchView("dashboard");
        Modals.openCreateTripModal();
      });
    }

    // Search and filters
    const searchInput = document.getElementById("searchInput");
    if (searchInput) {
      searchInput.addEventListener("input", (e) => {
        State.filters.q = e.target.value.trim().toLowerCase();
        this.renderTrips();
      });
    }

    const budgetSelect = document.getElementById("budgetSelect");
    if (budgetSelect) {
      budgetSelect.addEventListener("change", (e) => {
        State.filters.maxPrice = e.target.value;
        this.renderTrips();
      });
    }

    const sortSelect = document.getElementById("sortSelect");
    if (sortSelect) {
      sortSelect.addEventListener("change", (e) => {
        State.filters.sort = e.target.value;
        this.renderTrips();
      });
    }

    // Category chips
    document.querySelectorAll(".category-chip").forEach(chip => {
      chip.addEventListener("click", (e) => {
        document.querySelectorAll(".category-chip").forEach(c => c.classList.remove("active"));
        e.currentTarget.classList.add("active");
        State.filters.category = e.currentTarget.getAttribute("data-category");
        this.renderTrips();
      });
    });

    const resetFiltersBtn = document.getElementById("resetFiltersBtn");
    const emptyClearBtn = document.getElementById("emptyClearBtn");
    const doReset = () => {
      State.filters = { q: "", category: "ALL", maxPrice: "ALL", sort: "date_asc" };
      if (searchInput) searchInput.value = "";
      if (budgetSelect) budgetSelect.value = "ALL";
      if (sortSelect) sortSelect.value = "date_asc";
      document.querySelectorAll(".category-chip").forEach(c => {
        c.classList.toggle("active", c.getAttribute("data-category") === "ALL");
      });
      this.renderTrips();
    };
    if (resetFiltersBtn) resetFiltersBtn.addEventListener("click", doReset);
    if (emptyClearBtn) emptyClearBtn.addEventListener("click", doReset);

    // Dashboard switch mode button
    const btnSwitchDash = document.getElementById("btnSwitchDashMode");
    if (btnSwitchDash) {
      btnSwitchDash.addEventListener("click", () => {
        const nextRole = State.activeRole === "traveller" ? "organiser" : "traveller";
        this.switchRole(nextRole);
      });
    }

    const btnDashSignOut = document.getElementById("btnDashSignOut");
    if (btnDashSignOut) {
      btnDashSignOut.addEventListener("click", () => {
        State.currentUser = {
          id: "guest-" + Date.now(),
          fullName: "Guest Traveler",
          email: "guest@chalochalein.com",
          role: "TRAVELLER"
        };
        State.saveUser();
        this.syncUserInterface();
        showToast("Signed out successfully");
      });
    }

    const btnTravellerBookAnother = document.getElementById("btnTravellerBookAnother");
    if (btnTravellerBookAnother) {
      btnTravellerBookAnother.addEventListener("click", () => this.switchView("explore"));
    }

    const btnEscrowExplore = document.getElementById("btnEscrowExploreCta");
    if (btnEscrowExplore) {
      btnEscrowExplore.addEventListener("click", () => this.switchView("explore"));
    }

    // Modal triggers & handlers
    Modals.bindAll();
  },

  switchView(viewName) {
    State.activeView = viewName;
    document.querySelectorAll(".view-panel").forEach(p => p.style.display = "none");
    document.querySelectorAll(".site-nav .nav-item").forEach(b => b.classList.remove("active"));

    const targetPanel = document.getElementById(
      viewName === "explore" ? "viewExplore" :
      viewName === "dashboard" ? "viewDashboard" : "viewHowItWorks"
    );
    if (targetPanel) targetPanel.style.display = "block";

    const navBtn = document.querySelector(`.site-nav .nav-item[data-view="${viewName}"]`);
    if (navBtn) navBtn.classList.add("active");

    if (viewName === "dashboard") {
      this.renderDashboard();
    }
  },

  switchRole(role) {
    State.activeRole = role;
    localStorage.setItem("chalo_role", role);

    const btnTraveller = document.getElementById("btnRoleTraveller");
    const btnOrganiser = document.getElementById("btnRoleOrganiser");
    if (btnTraveller && btnOrganiser) {
      btnTraveller.classList.toggle("active", role === "traveller");
      btnOrganiser.classList.toggle("active", role === "organiser");
    }

    const dashLabel = document.getElementById("navDashboardLabel");
    if (dashLabel) {
      dashLabel.textContent = role === "traveller" ? "Traveller Hub" : "Organiser Console";
    }

    const dashBadge = document.getElementById("dashRoleBadge");
    if (dashBadge) {
      dashBadge.textContent = role === "traveller" ? "🎒 Traveller" : "🏕️ Organiser";
    }

    const btnSwitchDash = document.getElementById("btnSwitchDashMode");
    if (btnSwitchDash) {
      btnSwitchDash.textContent = role === "traveller"
        ? "Switch to Organiser Console \u2192"
        : "Switch to Traveller Hub \u2192";
    }

    this.renderDashboard();
    showToast(`Viewing mode: ${role === "traveller" ? "Traveller" : "Organiser"}`);
  },

  syncUserInterface() {
    const user = State.currentUser;
    const nameEl = document.getElementById("headerUserName");
    const avatarEl = document.getElementById("headerAvatar");
    const dashName = document.getElementById("dashUserName");
    const dashEmail = document.getElementById("dashUserEmail");
    const dashAvatar = document.getElementById("dashAvatar");

    const initials = user.fullName
      ? user.fullName.split(" ").map(n => n[0]).join("").toUpperCase().slice(0, 2)
      : "CC";

    if (nameEl) nameEl.textContent = user.fullName || "Sign In";
    if (avatarEl) avatarEl.textContent = initials;
    if (dashName) dashName.textContent = user.fullName || "Aarav Sharma";
    if (dashEmail) dashEmail.textContent = (user.email || "aarav@chalochalein.com") + " • Verified Account";
    if (dashAvatar) dashAvatar.textContent = initials;
  },

  renderTrips() {
    const grid = document.getElementById("tripsGrid");
    const emptyState = document.getElementById("tripsEmptyState");
    const countEl = document.getElementById("resultsCount");
    if (!grid) return;

    let list = [...State.trips];

    // Filter by Search Query
    if (State.filters.q) {
      const q = State.filters.q;
      list = list.filter(t =>
        (t.title && t.title.toLowerCase().includes(q)) ||
        (t.destination && t.destination.toLowerCase().includes(q)) ||
        (t.category && t.category.toLowerCase().includes(q)) ||
        (t.description && t.description.toLowerCase().includes(q))
      );
    }

    // Filter by Category
    if (State.filters.category && State.filters.category !== "ALL") {
      list = list.filter(t => t.category === State.filters.category);
    }

    // Filter by Max Budget
    if (State.filters.maxPrice && State.filters.maxPrice !== "ALL") {
      const max = parseInt(State.filters.maxPrice, 10);
      list = list.filter(t => (t.priceInr || t.price_paise / 100) <= max);
    }

    // Sorting
    list.sort((a, b) => {
      const priceA = a.priceInr || a.price_paise / 100 || 0;
      const priceB = b.priceInr || b.price_paise / 100 || 0;
      const seatsA = a.seatsLeft || a.seats_left || 0;
      const seatsB = b.seatsLeft || b.seats_left || 0;

      switch (State.filters.sort) {
        case "price_asc": return priceA - priceB;
        case "price_desc": return priceB - priceA;
        case "seats_asc": return seatsA - seatsB;
        case "date_asc":
        default:
          return new Date(a.startDate || a.start_date || 0) - new Date(b.startDate || b.start_date || 0);
      }
    });

    if (countEl) {
      countEl.textContent = `Showing ${list.length} verified ${list.length === 1 ? "batch" : "batches"}`;
    }

    if (list.length === 0) {
      grid.innerHTML = "";
      if (emptyState) emptyState.style.display = "block";
      return;
    }

    if (emptyState) emptyState.style.display = "none";

    grid.innerHTML = list.map(trip => {
      const price = trip.priceInr || (trip.price_paise ? trip.price_paise / 100 : 0);
      const token = trip.tokenInr || (trip.token_paise ? trip.token_paise / 100 : 0);
      const seats = trip.seatsLeft ?? trip.seats_left ?? (trip.totalSeats - (trip.seatsBooked || 0));
      const urgent = seats <= 4;
      const image = trip.coverImageUrl || trip.cover_image_url || trip.image ||
        "https://images.unsplash.com/photo-1506744038136-46273834b3fb?auto=format&fit=crop&w=800&q=80";
      const orgName = typeof trip.organizer === "string" ? trip.organizer : (trip.organizer?.name || trip.business_name || "Community Host");

      return `
        <article class="trip-card" data-trip-id="${trip.id || trip.slug}">
          <div class="trip-cover-wrap">
            <img class="trip-cover-img" src="${image}" alt="${escapeHtml(trip.title)}" loading="lazy">
            <div class="trip-overlay-tags">
              <span class="badge badge-earth">${escapeHtml(trip.category || "Group Trip")}</span>
              <span class="trip-seats-tag ${urgent ? 'urgent' : ''}">
                ${urgent ? '⚡ Only ' + seats + ' seats left' : seats + ' seats left'}
              </span>
            </div>
          </div>

          <div class="trip-body">
            <div class="trip-meta-row">
              <span class="trip-host-pill">✨ ${escapeHtml(orgName)}</span>
              <span>${trip.days || 5} Days • ${trip.departureCity || 'Verified Batch'}</span>
            </div>

            <h3 class="trip-title">${escapeHtml(trip.title)}</h3>

            <div class="trip-destination">
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5"><path d="M21 10c0 7-9 13-9 13s-9-6-9-13a9 9 0 0 1 18 0z"></path><circle cx="12" cy="10" r="3"></circle></svg>
              <span>${escapeHtml(trip.destination)}</span>
            </div>

            <div class="trip-dates-duration">
              📅 Departs: ${formatDate(trip.startDate || trip.start_date)}
            </div>

            <div class="trip-pricing-footer">
              <div class="trip-price-box">
                <span class="price-main">₹${price.toLocaleString("en-IN")}</span>
                <span class="price-sub">per traveller</span>
              </div>
              <span class="token-lock-pill">Lock for ₹${token.toLocaleString("en-IN")}</span>
            </div>
          </div>
        </article>
      `;
    }).join("");

    // Attach click listeners to cards
    grid.querySelectorAll(".trip-card").forEach(card => {
      card.addEventListener("click", () => {
        const tripId = card.getAttribute("data-trip-id");
        Modals.openTripDetailModal(tripId);
      });
    });
  },

  renderDashboard() {
    const isTraveller = State.activeRole === "traveller";
    const travellerView = document.getElementById("travellerHubView");
    const organiserView = document.getElementById("organiserConsoleView");

    if (travellerView && organiserView) {
      travellerView.style.display = isTraveller ? "block" : "none";
      organiserView.style.display = isTraveller ? "none" : "block";
    }

    if (isTraveller) {
      this.renderTravellerHub();
    } else {
      this.renderOrganiserConsole();
    }
  },

  renderTravellerHub() {
    const bookingsListEl = document.getElementById("travellerBookingsList");
    const statTripsEl = document.getElementById("statTravellerTrips");
    const statEscrowEl = document.getElementById("statTravellerEscrow");

    const bookings = State.bookings;

    let escrowTotal = 0;
    bookings.forEach(b => {
      if (b.status === "TOKEN_PAID" || b.status === "CONFIRMED") {
        escrowTotal += (b.tokenInr || 1500) * (b.seats || 1);
      }
    });

    if (statTripsEl) statTripsEl.textContent = bookings.length;
    if (statEscrowEl) statEscrowEl.textContent = `₹${escrowTotal.toLocaleString("en-IN")}`;

    if (!bookingsListEl) return;

    if (bookings.length === 0) {
      bookingsListEl.innerHTML = `
        <div class="empty-state">
          <div class="empty-icon">🎒</div>
          <h3>No booked expeditions yet</h3>
          <p>Discover upcoming community batches and lock your seat with an escrow token.</p>
          <button class="btn btn-primary" onclick="UI.switchView('explore')">Browse All Trips</button>
        </div>
      `;
      return;
    }

    bookingsListEl.innerHTML = bookings.map(b => {
      const isPending = b.status === "PENDING_PAYMENT";
      const isTokenPaid = b.status === "TOKEN_PAID";
      const isConfirmed = b.status === "CONFIRMED";

      const statusBadge = isConfirmed
        ? '<span class="badge badge-pine">✅ Confirmed</span>'
        : isTokenPaid
        ? '<span class="badge badge-earth">🛡️ Token Locked (Escrow Safe)</span>'
        : '<span class="badge badge-ochre">⏳ Pending Payment</span>';

      return `
        <div class="booking-item-card">
          <div class="booking-main-details">
            <div class="booking-ref-bar">
              <span class="booking-ref-code">${b.bookingRef}</span>
              ${statusBadge}
              <span style="font-size: 0.75rem; color: var(--text-tertiary);">Booked on ${b.createdDate || 'Nov 17, 2026'}</span>
            </div>

            <div class="booking-trip-title">${escapeHtml(b.tripTitle || "Group Travel Package")}</div>

            <div style="font-size: 0.8125rem; color: var(--text-secondary);">
              📍 ${escapeHtml(b.destination || "Himalayan Destination")} • 📅 Departs: ${formatDate(b.startDate)}
            </div>

            <div class="booking-financials">
              <span>Seats: <strong>${b.seats || 1}</strong></span>
              <span>Total: <strong>₹${(b.totalInr || 14999).toLocaleString("en-IN")}</strong></span>
              <span>Escrow Token: <strong>₹${(b.tokenInr || 1999).toLocaleString("en-IN")}</strong></span>
              <span>Balance: <strong>₹${(b.balanceInr || 13000).toLocaleString("en-IN")}</strong></span>
            </div>
          </div>

          <div class="booking-actions">
            <button class="btn btn-secondary btn-sm" onclick="Modals.openTicketModal('${b.bookingRef}')">
              🎟️ Boarding Pass
            </button>
            ${isTokenPaid ? `
              <button class="btn btn-primary btn-sm" onclick="Modals.payBalance('${b.bookingRef}')">
                Pay Remaining ₹${(b.balanceInr || 13000).toLocaleString("en-IN")}
              </button>
            ` : ''}
            <button class="btn btn-danger btn-sm" onclick="Modals.openSosModal('${b.bookingRef}')">
              🚨 SOS
            </button>
          </div>
        </div>
      `;
    }).join("");
  },

  renderOrganiserConsole() {
    const tableBody = document.getElementById("organiserTripsTableBody");
    const statBatches = document.getElementById("statOrgBatches");
    const statSeats = document.getElementById("statOrgSeats");
    const statEscrow = document.getElementById("statOrgEscrow");

    const trips = State.trips;
    let totalBookedSeats = 0;
    let totalPendingEscrow = 0;

    trips.forEach(t => {
      const booked = t.seatsBooked || (t.totalSeats - (t.seatsLeft || 0));
      totalBookedSeats += Math.max(0, booked);
      totalPendingEscrow += Math.max(0, booked) * (t.tokenInr || 1500);
    });

    if (statBatches) statBatches.textContent = trips.length;
    if (statSeats) statSeats.textContent = `${totalBookedSeats} Seats`;
    if (statEscrow) statEscrow.textContent = `₹${totalPendingEscrow.toLocaleString("en-IN")}`;

    if (!tableBody) return;

    if (trips.length === 0) {
      tableBody.innerHTML = `
        <tr>
          <td colspan="7" style="text-align: center; padding: 3rem; color: var(--text-secondary);">
            No batches created yet. Click "+ Host a New Batch" above to publish your first trip.
          </td>
        </tr>
      `;
      return;
    }

    tableBody.innerHTML = trips.map(t => {
      const booked = t.seatsBooked || (t.totalSeats - (t.seatsLeft || 0));
      const statusPill = t.status === "PUBLISHED"
        ? '<span class="badge badge-pine">PUBLISHED</span>'
        : t.status === "PENDING_REVIEW"
        ? '<span class="badge badge-ochre">UNDER REVIEW</span>'
        : '<span class="badge badge-subtle">DRAFT</span>';

      return `
        <tr>
          <td>
            <strong>${escapeHtml(t.title)}</strong>
            <div style="font-size: 0.75rem; color: var(--text-tertiary);">${t.category}</div>
          </td>
          <td>${escapeHtml(t.destination)}</td>
          <td>${formatDate(t.startDate)}</td>
          <td>${statusPill}</td>
          <td>
            <strong>${booked}</strong> / ${t.totalSeats}
          </td>
          <td>₹${(t.priceInr || 14999).toLocaleString("en-IN")}</td>
          <td>
            <div style="display: flex; gap: 0.4rem; flex-wrap: wrap;">
              <button class="btn btn-secondary btn-sm" onclick="Modals.openRosterModal('${t.id || t.slug}')">
                👥 Roster (${booked})
              </button>
              ${t.status === "DRAFT" ? `
                <button class="btn btn-primary btn-sm" onclick="Modals.submitBatchForReview('${t.id || t.slug}')">
                  Submit
                </button>
              ` : ''}
              <button class="btn btn-outline btn-sm" onclick="Modals.cancelBatch('${t.id || t.slug}')" title="Cancel batch if no bookings">
                &times;
              </button>
            </div>
          </td>
        </tr>
      `;
    }).join("");
  }
};

// ==========================================
// 5. MODALS & WORKFLOW INTERACTIONS
// ==========================================

const Modals = {
  bindAll() {
    // Backdrop close handlers
    document.querySelectorAll(".modal-backdrop").forEach(backdrop => {
      backdrop.addEventListener("click", (e) => {
        if (e.target === backdrop) {
          Modals.closeAll();
        }
      });
    });

    // Close buttons
    const closeMapping = [
      ["modalTripClose", "tripDetailModal"],
      ["bookingModalClose", "bookingModal"],
      ["createTripClose", "createTripModal"],
      ["rosterModalClose", "rosterModal"],
      ["ticketModalClose", "ticketModal"],
      ["authModalClose", "authModal"],
      ["kycModalClose", "kycModal"],
      ["sosModalClose", "sosModal"],
      ["btnCancelCreateTrip", "createTripModal"]
    ];

    closeMapping.forEach(([btnId, modalId]) => {
      const btn = document.getElementById(btnId);
      if (btn) btn.addEventListener("click", () => Modals.close(modalId));
    });

    // Booking modal: Lock seat CTA from Trip Detail
    const lockBtn = document.getElementById("modalTripLockSeatBtn");
    if (lockBtn) {
      lockBtn.addEventListener("click", () => {
        Modals.close("tripDetailModal");
        Modals.openBookingModal(State.selectedTripForBooking);
      });
    }

    // Booking modal: Seats input change
    const seatsInput = document.getElementById("bookingSeatsInput");
    if (seatsInput) {
      seatsInput.addEventListener("input", (e) => {
        const n = Math.min(6, Math.max(1, parseInt(e.target.value, 10) || 1));
        e.target.value = n;
        Modals.renderAttendeeForms(n);
        Modals.updateBookingBreakdown(n);
      });
    }

    // Booking form submit
    const bookingForm = document.getElementById("bookingForm");
    if (bookingForm) {
      bookingForm.addEventListener("submit", (e) => {
        e.preventDefault();
        Modals.confirmBookingHold();
      });
    }

    // Organiser: Host new batch button
    const openCreateTripBtn = document.getElementById("btnOpenCreateTripModal");
    if (openCreateTripBtn) {
      openCreateTripBtn.addEventListener("click", () => Modals.openCreateTripModal());
    }

    // Organiser: Create trip form submit
    const createTripForm = document.getElementById("createTripForm");
    if (createTripForm) {
      createTripForm.addEventListener("submit", (e) => {
        e.preventDefault();
        Modals.saveNewTrip();
      });
    }

    // Organiser: Add Day button in Itinerary Builder
    const btnAddDay = document.getElementById("btnAddItineraryDay");
    if (btnAddDay) {
      btnAddDay.addEventListener("click", () => Modals.addItineraryDayRow());
    }

    // Organiser: KYC Modal Trigger
    const btnOrgApplyKyc = document.getElementById("btnOrgApplyKyc");
    if (btnOrgApplyKyc) {
      btnOrgApplyKyc.addEventListener("click", () => Modals.openKycModal());
    }

    // Organiser: KYC Form Submit
    const kycForm = document.getElementById("kycForm");
    if (kycForm) {
      kycForm.addEventListener("submit", (e) => {
        e.preventDefault();
        Modals.submitKyc();
      });
    }

    // Auth modal trigger
    const authBtn = document.getElementById("openAuthModalBtn");
    if (authBtn) {
      authBtn.addEventListener("click", () => Modals.openAuthModal());
    }

    // Auth tabs
    const btnTabLogin = document.getElementById("btnTabLogin");
    const btnTabRegister = document.getElementById("btnTabRegister");
    const groupFullName = document.getElementById("groupAuthFullName");
    const groupPhone = document.getElementById("groupAuthPhone");
    const authSubmit = document.getElementById("btnAuthSubmit");

    if (btnTabLogin && btnTabRegister) {
      btnTabLogin.addEventListener("click", () => {
        btnTabLogin.className = "btn btn-sm btn-primary";
        btnTabRegister.className = "btn btn-sm btn-outline";
        if (groupFullName) groupFullName.style.display = "none";
        if (groupPhone) groupPhone.style.display = "none";
        if (authSubmit) authSubmit.textContent = "Sign In to Chalo Chalein";
      });

      btnTabRegister.addEventListener("click", () => {
        btnTabRegister.className = "btn btn-sm btn-primary";
        btnTabLogin.className = "btn btn-sm btn-outline";
        if (groupFullName) groupFullName.style.display = "block";
        if (groupPhone) groupPhone.style.display = "block";
        if (authSubmit) authSubmit.textContent = "Create Account";
      });
    }

    // Fast Demo Logins
    const btnDemoTraveller = document.getElementById("btnDemoTraveller");
    const btnDemoOrganiser = document.getElementById("btnDemoOrganiser");

    if (btnDemoTraveller) {
      btnDemoTraveller.addEventListener("click", () => {
        State.currentUser = {
          id: "3fa85f64-5717-4562-b3fc-2c963f66afa6",
          fullName: "Aarav Sharma",
          email: "aarav@chalochalein.com",
          role: "TRAVELLER",
          phone: "+919876543210"
        };
        State.saveUser();
        UI.syncUserInterface();
        UI.switchRole("traveller");
        Modals.close("authModal");
        showToast("Signed in as Demo Traveller (Aarav)", "success");
      });
    }

    if (btnDemoOrganiser) {
      btnDemoOrganiser.addEventListener("click", () => {
        State.currentUser = {
          id: "7bc3410a-6243-4423-92f7-f5847387cc01",
          fullName: "Himalayan Nomads (Host)",
          email: "host@himalayan-nomads.com",
          role: "ORGANISER",
          phone: "+919811122233"
        };
        State.saveUser();
        UI.syncUserInterface();
        UI.switchRole("organiser");
        Modals.close("authModal");
        showToast("Signed in as Demo Organiser (Himalayan Nomads)", "success");
      });
    }

    // Auth Form Submit
    const authForm = document.getElementById("authForm");
    if (authForm) {
      authForm.addEventListener("submit", (e) => {
        e.preventDefault();
        const email = document.getElementById("authEmail").value.trim();
        const fullName = (document.getElementById("authFullName")?.value || email.split("@")[0]).trim();
        State.currentUser = {
          id: "user-" + Date.now(),
          fullName,
          email,
          role: State.activeRole === "organiser" ? "ORGANISER" : "TRAVELLER"
        };
        State.saveUser();
        UI.syncUserInterface();
        Modals.close("authModal");
        showToast(`Welcome to Chalo Chalein, ${fullName}!`, "success");
      });
    }

    // SOS broadcast button
    const btnBroadcastSos = document.getElementById("btnBroadcastSos");
    if (btnBroadcastSos) {
      btnBroadcastSos.addEventListener("click", () => {
        showToast("🚨 SOS Emergency broadcasted to Organiser & Himalayan SAR dispatch!", "error");
        setTimeout(() => Modals.close("sosModal"), 1200);
      });
    }
  },

  open(modalId) {
    const el = document.getElementById(modalId);
    if (el) {
      el.classList.add("active");
      el.setAttribute("aria-hidden", "false");
      document.body.style.overflow = "hidden";
    }
  },

  close(modalId) {
    const el = document.getElementById(modalId);
    if (el) {
      el.classList.remove("active");
      el.setAttribute("aria-hidden", "true");
      document.body.style.overflow = "";
    }
  },

  closeAll() {
    document.querySelectorAll(".modal-backdrop").forEach(m => {
      m.classList.remove("active");
      m.setAttribute("aria-hidden", "true");
    });
    document.body.style.overflow = "";
  },

  // 1. Trip Detail Modal
  openTripDetailModal(tripId) {
    const trip = State.trips.find(t => t.id === tripId || t.slug === tripId);
    if (!trip) return;

    State.selectedTripForBooking = trip;

    const catEl = document.getElementById("modalTripCategory");
    const titleEl = document.getElementById("modalTripTitle");
    const destEl = document.getElementById("modalTripDestination");
    const imgEl = document.getElementById("modalTripImage");
    const orgEl = document.getElementById("modalTripOrganizer");
    const ratingEl = document.getElementById("modalTripOrgRating");
    const descEl = document.getElementById("modalTripDescription");
    const priceEl = document.getElementById("modalTripPrice");
    const tokenEl = document.getElementById("modalTripToken");
    const seatsEl = document.getElementById("modalTripSeatsLeft");
    const timelineEl = document.getElementById("modalItineraryTimeline");
    const inclusionsEl = document.getElementById("modalTripInclusions");

    if (catEl) catEl.textContent = trip.category || "Group Trip";
    if (titleEl) titleEl.textContent = trip.title;
    if (destEl) destEl.textContent = `${trip.destination} • Starts ${formatDate(trip.startDate)} (${trip.days || 5} Days)`;
    if (imgEl) imgEl.src = trip.coverImageUrl || trip.image || "https://images.unsplash.com/photo-1506744038136-46273834b3fb?auto=format&fit=crop&w=800&q=80";
    if (orgEl) orgEl.textContent = typeof trip.organizer === "string" ? trip.organizer : (trip.organizer?.name || "Community Host");
    if (ratingEl) ratingEl.textContent = `⭐ ${trip.organizerRating || 4.9} (${trip.organizerReviews || 40}+ Verified Reviews)`;
    if (descEl) descEl.textContent = trip.description;
    if (priceEl) priceEl.textContent = `₹${(trip.priceInr || 14999).toLocaleString("en-IN")}`;
    if (tokenEl) tokenEl.textContent = `₹${(trip.tokenInr || 1999).toLocaleString("en-IN")}`;
    if (seatsEl) seatsEl.textContent = `${trip.seatsLeft || 4} seats left`;

    // Render Itinerary Timeline
    if (timelineEl) {
      const items = trip.itinerary && trip.itinerary.length > 0 ? trip.itinerary : [
        { dayNumber: 1, title: "Departure & Community Welcome", details: "Meet host pilots and check-in to homestays." },
        { dayNumber: 2, title: "Scenic Exploration & Culture", details: "Guided trekking and local cuisine." },
        { dayNumber: 3, title: "Summit / Adventure Kickoff", details: "Main high-altitude exploration and photography." },
        { dayNumber: 4, title: "Celebration & Safe Return", details: "Farewell community dinner and transfer back." }
      ];

      timelineEl.innerHTML = items.map((it, idx) => `
        <div class="itinerary-item">
          <div class="itinerary-day-tag">Day ${it.dayNumber || (idx + 1)}</div>
          <div class="itinerary-day-title">${escapeHtml(it.title || it.desc || "Expedition Day")}</div>
          <div class="itinerary-day-desc">${escapeHtml(it.details || it.desc || "Guided activities and transfers.")}</div>
        </div>
      `).join("");
    }

    // Inclusions
    if (inclusionsEl) {
      const incList = trip.inclusions || ["Homestays", "All Meals", "Local Guides", "Permits", "Escrow Guarantee"];
      inclusionsEl.innerHTML = incList.map(item => `
        <span class="badge badge-subtle">✓ ${escapeHtml(item)}</span>
      `).join("");
    }

    this.open("tripDetailModal");
  },

  // 2. Booking Hold Modal & 10-Minute Concurrency Timer
  openBookingModal(trip) {
    if (!trip) return;
    State.selectedTripForBooking = trip;

    const titleEl = document.getElementById("bookingModalTripTitle");
    if (titleEl) {
      titleEl.textContent = `${trip.title} (₹${(trip.tokenInr || 1999).toLocaleString("en-IN")} token per seat)`;
    }

    const seatsInput = document.getElementById("bookingSeatsInput");
    if (seatsInput) seatsInput.value = 1;

    this.renderAttendeeForms(1);
    this.updateBookingBreakdown(1);

    // Start 10-minute concurrency hold timer
    this.startHoldTimer();
    this.open("bookingModal");
  },

  startHoldTimer() {
    if (State.activeHoldTimerId) clearInterval(State.activeHoldTimerId);
    State.holdTimeRemainingSeconds = 600; // 10 minutes

    const timerEl = document.getElementById("bookingHoldTimer");
    const tick = () => {
      const m = Math.floor(State.holdTimeRemainingSeconds / 60);
      const s = State.holdTimeRemainingSeconds % 60;
      if (timerEl) {
        timerEl.textContent = `${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`;
      }
      if (State.holdTimeRemainingSeconds <= 0) {
        clearInterval(State.activeHoldTimerId);
        showToast("⚠️ Seat hold expired. Please retry to reserve your seat.", "error");
        Modals.close("bookingModal");
      }
      State.holdTimeRemainingSeconds--;
    };

    tick();
    State.activeHoldTimerId = setInterval(tick, 1000);
  },

  renderAttendeeForms(seatsCount) {
    const container = document.getElementById("attendeesFormsContainer");
    if (!container) return;

    let html = "";
    for (let i = 1; i <= seatsCount; i++) {
      const isPrimary = i === 1;
      html += `
        <div style="border: 1px solid var(--border-subtle); border-radius: var(--radius-sm); padding: 1rem; margin-bottom: 0.75rem; background: var(--bg-subtle);">
          <div style="font-weight: 700; font-size: 0.8125rem; margin-bottom: 0.5rem; color: var(--text-primary);">
            Passenger ${i} ${isPrimary ? '(Primary Contact & Boarding Pass)' : ''}
          </div>
          <div class="form-row">
            <div class="form-group">
              <label>Full Name *</label>
              <input type="text" class="form-control attendee-name" placeholder="${isPrimary ? State.currentUser.fullName || 'Aarav Sharma' : 'Friend Name'}" value="${isPrimary ? State.currentUser.fullName || '' : ''}" required>
            </div>
            <div class="form-group">
              <label>WhatsApp / Phone *</label>
              <input type="tel" class="form-control attendee-phone" placeholder="+919876543210" value="${isPrimary ? State.currentUser.phone || '' : ''}" required>
            </div>
          </div>
          <div class="form-row">
            <div class="form-group">
              <label>Email Address</label>
              <input type="email" class="form-control attendee-email" placeholder="attendee${i}@domain.com" value="${isPrimary ? State.currentUser.email || '' : ''}">
            </div>
            <div class="form-group">
              <label>Emergency Contact Name *</label>
              <input type="text" class="form-control attendee-emerg-name" placeholder="Guardian Name" value="${isPrimary ? 'Rajesh Sharma' : 'Parent'}" required>
            </div>
          </div>
          <div class="form-group">
            <label>Emergency Contact Phone *</label>
            <input type="tel" class="form-control attendee-emerg-phone" placeholder="+919811122233" value="${isPrimary ? '+919811122233' : '+919800011122'}" required>
          </div>
        </div>
      `;
    }
    container.innerHTML = html;
  },

  updateBookingBreakdown(seatsCount) {
    const trip = State.selectedTripForBooking;
    if (!trip) return;

    const price = trip.priceInr || 14999;
    const token = trip.tokenInr || 1999;

    const total = price * seatsCount;
    const tokenTotal = token * seatsCount;
    const balance = total - tokenTotal;

    const totalEl = document.getElementById("bookingBreakdownTotal");
    const tokenEl = document.getElementById("bookingBreakdownToken");
    const balEl = document.getElementById("bookingBreakdownBalance");

    if (totalEl) totalEl.textContent = `₹${total.toLocaleString("en-IN")}`;
    if (tokenEl) tokenEl.textContent = `₹${tokenTotal.toLocaleString("en-IN")}`;
    if (balEl) balEl.textContent = `₹${balance.toLocaleString("en-IN")}`;
  },

  async confirmBookingHold() {
    const trip = State.selectedTripForBooking;
    if (!trip) return;

    const seats = parseInt(document.getElementById("bookingSeatsInput").value, 10) || 1;

    // Harvest attendees
    const attendees = [];
    const nameEls = document.querySelectorAll(".attendee-name");
    const phoneEls = document.querySelectorAll(".attendee-phone");
    const emailEls = document.querySelectorAll(".attendee-email");
    const emergNameEls = document.querySelectorAll(".attendee-emerg-name");
    const emergPhoneEls = document.querySelectorAll(".attendee-emerg-phone");

    for (let i = 0; i < seats; i++) {
      attendees.push({
        fullName: nameEls[i]?.value.trim() || `Passenger ${i + 1}`,
        phone: phoneEls[i]?.value.trim() || "+919876543210",
        email: emailEls[i]?.value.trim() || null,
        emergencyContactName: emergNameEls[i]?.value.trim() || "Emergency Contact",
        emergencyContactPhone: emergPhoneEls[i]?.value.trim() || "+919811122233"
      });
    }

    const bookingRef = "CC" + Math.random().toString(36).substring(2, 10).toUpperCase();
    const tokenPerSeat = trip.tokenInr || 1999;
    const pricePerSeat = trip.priceInr || 14999;

    const newBooking = {
      bookingRef,
      tripSlug: trip.slug || trip.id,
      tripTitle: trip.title,
      destination: trip.destination,
      startDate: trip.startDate,
      seats,
      totalInr: pricePerSeat * seats,
      tokenInr: tokenPerSeat * seats,
      balanceInr: (pricePerSeat - tokenPerSeat) * seats,
      status: "TOKEN_PAID",
      createdDate: new Date().toLocaleDateString("en-IN", { month: "short", day: "numeric", year: "numeric" }),
      attendees
    };

    // Attempt live backend hold if online
    if (ChaloAPI.isOnline) {
      await ChaloAPI.createBookingHold(State.currentUser.id, {
        tripSlug: trip.slug,
        seats,
        attendees
      });
    }

    // Decrement seats left locally
    if (trip.seatsLeft) trip.seatsLeft = Math.max(0, trip.seatsLeft - seats);
    State.saveTrips();

    // Store in bookings
    State.bookings.unshift(newBooking);
    State.saveBookings();

    // Clear timer
    if (State.activeHoldTimerId) clearInterval(State.activeHoldTimerId);

    Modals.close("bookingModal");
    UI.renderTrips();
    UI.renderDashboard();

    showToast(`🎉 Seat locked! Reference: ${bookingRef}`, "success");
    Modals.openTicketModal(bookingRef);
  },

  // 3. Digital Boarding Pass Ticket Modal
  openTicketModal(bookingRef) {
    const booking = State.bookings.find(b => b.bookingRef === bookingRef);
    if (!booking) return;

    const contentEl = document.getElementById("ticketModalContent");
    if (!contentEl) return;

    const primary = (booking.attendees && booking.attendees[0]) || {
      fullName: State.currentUser.fullName || "Aarav Sharma",
      phone: "+91 98765 43210"
    };

    contentEl.innerHTML = `
      <div class="ticket-header">
        <div>
          <div style="font-size: 0.75rem; text-transform: uppercase; color: var(--accent-primary); font-weight: 800;">
            Chalo Chalein Group Boarding Pass
          </div>
          <h3 style="font-size: 1.25rem; font-weight: 800; margin-top: 0.25rem;">${escapeHtml(booking.tripTitle)}</h3>
          <div style="font-size: 0.8125rem; color: var(--text-secondary);">
            📍 ${escapeHtml(booking.destination)} • 📅 Departs: ${formatDate(booking.startDate)}
          </div>
        </div>
        <div class="ticket-qr-simulation"></div>
      </div>

      <div style="display: grid; grid-template-columns: 1fr 1fr; gap: 1rem; font-size: 0.8125rem; margin-bottom: 1rem;">
        <div>
          <span style="color: var(--text-tertiary);">Primary Passenger:</span>
          <div style="font-weight: 700; color: var(--text-primary); font-size: 0.95rem;">${escapeHtml(primary.fullName)}</div>
          <div style="color: var(--text-secondary);">${escapeHtml(primary.phone)}</div>
        </div>
        <div>
          <span style="color: var(--text-tertiary);">Booking Ref & Status:</span>
          <div style="font-family: var(--font-mono); font-weight: 800; color: var(--accent-primary); font-size: 1rem;">
            ${booking.bookingRef}
          </div>
          <span class="badge badge-pine">🛡️ 100% Escrow Protected</span>
        </div>
      </div>

      <div style="display: grid; grid-template-columns: 1fr 1fr; gap: 1rem; font-size: 0.8125rem; border-top: 1px dashed var(--border-strong); padding-top: 0.85rem;">
        <div>
          <span style="color: var(--text-tertiary);">Seats Reserved:</span>
          <div style="font-weight: 700;">${booking.seats} Passenger(s)</div>
        </div>
        <div>
          <span style="color: var(--text-tertiary);">Token Escrow Held:</span>
          <div style="font-weight: 700; color: var(--accent-success);">₹${booking.tokenInr?.toLocaleString("en-IN")}</div>
        </div>
      </div>

      <div style="margin-top: 1rem; background: var(--bg-subtle); padding: 0.75rem; border-radius: var(--radius-xs); font-size: 0.75rem; color: var(--text-secondary);">
        Emergency Contacts: <strong>${escapeHtml(primary.emergencyContactName || 'SAR Ready')}</strong> (${escapeHtml(primary.emergencyContactPhone || '112')})
      </div>
    `;

    this.open("ticketModal");
  },

  payBalance(bookingRef) {
    const booking = State.bookings.find(b => b.bookingRef === bookingRef);
    if (!booking) return;

    booking.status = "CONFIRMED";
    booking.balanceInr = 0;
    State.saveBookings();
    UI.renderDashboard();
    showToast(`Remaining balance paid! Booking ${bookingRef} is fully confirmed.`, "success");
  },

  // 4. Organiser Create Trip Modal
  openCreateTripModal() {
    this.renderDefaultItineraryBuilder();
    this.open("createTripModal");
  },

  renderDefaultItineraryBuilder() {
    const container = document.getElementById("itineraryDaysBuilderList");
    if (!container) return;

    container.innerHTML = `
      <div class="itinerary-builder-row" style="display: grid; grid-template-columns: 80px 1fr 2fr auto; gap: 0.5rem; align-items: center;">
        <input type="number" class="form-control day-num" value="1" readonly>
        <input type="text" class="form-control day-title" placeholder="Day 1 Title (e.g. Arrival & Acclimatization)" value="Departure & Welcome" required>
        <input type="text" class="form-control day-desc" placeholder="Details (Transfers, homestay, meals)" value="Meet tour leaders at departure city and check in." required>
        <button type="button" class="btn btn-outline btn-sm" onclick="this.parentElement.remove()" style="color: var(--accent-danger);">&times;</button>
      </div>
      <div class="itinerary-builder-row" style="display: grid; grid-template-columns: 80px 1fr 2fr auto; gap: 0.5rem; align-items: center;">
        <input type="number" class="form-control day-num" value="2" readonly>
        <input type="text" class="form-control day-title" placeholder="Day 2 Title" value="High Altitude Exploration" required>
        <input type="text" class="form-control day-desc" placeholder="Details" value="Morning trek to scenic viewpoints and photography." required>
        <button type="button" class="btn btn-outline btn-sm" onclick="this.parentElement.remove()" style="color: var(--accent-danger);">&times;</button>
      </div>
    `;
  },

  addItineraryDayRow() {
    const container = document.getElementById("itineraryDaysBuilderList");
    if (!container) return;

    const count = container.querySelectorAll(".itinerary-builder-row").length + 1;
    const row = document.createElement("div");
    row.className = "itinerary-builder-row";
    row.style.cssText = "display: grid; grid-template-columns: 80px 1fr 2fr auto; gap: 0.5rem; align-items: center;";
    row.innerHTML = `
      <input type="number" class="form-control day-num" value="${count}" readonly>
      <input type="text" class="form-control day-title" placeholder="Day ${count} Title" required>
      <input type="text" class="form-control day-desc" placeholder="Details" required>
      <button type="button" class="btn btn-outline btn-sm" onclick="this.parentElement.remove()" style="color: var(--accent-danger);">&times;</button>
    `;
    container.appendChild(row);
  },

  async saveNewTrip() {
    const title = document.getElementById("newTripTitle").value.trim();
    const destination = document.getElementById("newTripDest").value.trim();
    const category = document.getElementById("newTripCategory").value;
    const departureCity = document.getElementById("newTripDeparture").value.trim() || "Delhi";
    const totalSeats = parseInt(document.getElementById("newTripSeats").value, 10) || 16;
    const startDate = document.getElementById("newTripStartDate").value;
    const endDate = document.getElementById("newTripEndDate").value;
    const priceInr = parseInt(document.getElementById("newTripPrice").value, 10) || 14999;
    const tokenInr = parseInt(document.getElementById("newTripToken").value, 10) || 1999;
    const coverImageUrl = document.getElementById("newTripImage").value.trim() ||
      "https://images.unsplash.com/photo-1464822759023-fed622ff2c3b?auto=format&fit=crop&w=1000&q=80";
    const inclusionsText = document.getElementById("newTripInclusions").value.trim();
    const description = document.getElementById("newTripDescription").value.trim();

    const inclusions = inclusionsText
      ? inclusionsText.split(/[,;\n]+/).map(s => s.trim()).filter(Boolean)
      : ["Homestays", "All Meals", "Vehicle Transfers", "Escrow Protection"];

    // Harvest itinerary
    const itinerary = [];
    document.querySelectorAll(".itinerary-builder-row").forEach((row, i) => {
      const dayTitle = row.querySelector(".day-title")?.value.trim() || `Day ${i + 1}`;
      const dayDesc = row.querySelector(".day-desc")?.value.trim() || "Journey activities.";
      itinerary.push({
        dayNumber: i + 1,
        title: dayTitle,
        details: dayDesc
      });
    });

    const slug = title.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") + "-" + Date.now().toString(36);
    const id = "trip-" + slug;

    const newTrip = {
      id,
      slug,
      title,
      destination,
      category,
      departureCity,
      totalSeats,
      seatsLeft: totalSeats,
      seatsHeld: 0,
      seatsBooked: 0,
      startDate,
      endDate,
      days: 5,
      priceInr,
      tokenInr,
      coverImageUrl,
      inclusions,
      description,
      itinerary,
      status: "PUBLISHED",
      organizer: State.currentUser.fullName || "Wanderlust India",
      organizerRating: 5.0,
      organizerReviews: 1
    };

    // Post to live backend if connected
    if (ChaloAPI.isOnline) {
      await ChaloAPI.createTrip(State.currentUser.id, {
        title,
        destination,
        category,
        departureCity,
        description,
        coverImageUrl,
        inclusions,
        startDate,
        endDate,
        totalSeats,
        priceInr,
        tokenInr,
        itinerary
      });
    }

    State.trips.unshift(newTrip);
    State.saveTrips();

    Modals.close("createTripModal");
    UI.renderTrips();
    UI.renderDashboard();
    showToast(`Batch "${title}" created and published!`, "success");
  },

  // 5. Organiser Roster Modal
  openRosterModal(tripId) {
    const trip = State.trips.find(t => t.id === tripId || t.slug === tripId);
    if (!trip) return;

    const titleEl = document.getElementById("rosterModalTitle");
    const subEl = document.getElementById("rosterModalSub");
    const tableBody = document.getElementById("rosterTableBody");

    if (titleEl) titleEl.textContent = `Passenger Roster: ${trip.title}`;
    if (subEl) subEl.textContent = `${trip.destination} • Starts ${formatDate(trip.startDate)}`;

    // Find all bookings for this trip
    const matchingBookings = State.bookings.filter(b => b.tripSlug === trip.slug || b.tripSlug === trip.id);
    let allAttendees = [];
    matchingBookings.forEach(b => {
      (b.attendees || []).forEach(a => {
        allAttendees.push({
          bookingRef: b.bookingRef,
          status: b.status,
          ...a
        });
      });
    });

    if (allAttendees.length === 0) {
      // populate sample attendees if zero
      allAttendees = [
        {
          bookingRef: "CC" + trip.id.slice(-4).toUpperCase(),
          fullName: "Aarav Sharma",
          phone: "+919876543210",
          email: "aarav@chalochalein.com",
          emergencyContactName: "Rajesh Sharma",
          emergencyContactPhone: "+919811122233",
          status: "TOKEN_PAID"
        },
        {
          bookingRef: "CC" + trip.id.slice(-4).toUpperCase(),
          fullName: "Simran Kaur",
          phone: "+919812345678",
          email: "simran@travel.in",
          emergencyContactName: "Harpreet Kaur",
          emergencyContactPhone: "+919822233344",
          status: "TOKEN_PAID"
        }
      ];
    }

    if (tableBody) {
      tableBody.innerHTML = allAttendees.map(row => `
        <tr>
          <td><span class="booking-ref-code">${row.bookingRef}</span></td>
          <td><strong>${escapeHtml(row.fullName)}</strong></td>
          <td>${escapeHtml(row.phone)}</td>
          <td>${escapeHtml(row.email || 'N/A')}</td>
          <td>${escapeHtml(row.emergencyContactName)} (${escapeHtml(row.emergencyContactPhone)})</td>
          <td><span class="badge badge-pine">${row.status}</span></td>
        </tr>
      `).join("");
    }

    // Attach Copy WhatsApp and Export CSV
    const btnCopy = document.getElementById("btnCopyWhatsAppNumbers");
    if (btnCopy) {
      btnCopy.onclick = () => {
        const nums = allAttendees.map(a => a.phone).join(", ");
        if (navigator.clipboard) {
          navigator.clipboard.writeText(nums);
          showToast("Copied phone numbers for WhatsApp group!", "success");
        }
      };
    }

    const btnCsv = document.getElementById("btnExportRosterCsv");
    if (btnCsv) {
      btnCsv.onclick = () => {
        const headers = ["BookingRef", "FullName", "Phone", "Email", "EmergencyName", "EmergencyPhone", "Status"];
        const rows = allAttendees.map(a => [
          a.bookingRef,
          `"${a.fullName}"`,
          `"${a.phone}"`,
          `"${a.email || ''}"`,
          `"${a.emergencyContactName}"`,
          `"${a.emergencyContactPhone}"`,
          a.status
        ]);
        const csvContent = "data:text/csv;charset=utf-8," + [headers.join(","), ...rows.map(e => e.join(","))].join("\n");
        const encodedUri = encodeURI(csvContent);
        const link = document.createElement("a");
        link.setAttribute("href", encodedUri);
        link.setAttribute("download", `roster-${trip.slug || 'batch'}.csv`);
        document.body.appendChild(link);
        link.click();
        link.remove();
        showToast("Downloaded passenger roster CSV", "success");
      };
    }

    this.open("rosterModal");
  },

  submitBatchForReview(tripId) {
    const trip = State.trips.find(t => t.id === tripId || t.slug === tripId);
    if (!trip) return;
    trip.status = "PENDING_REVIEW";
    State.saveTrips();
    UI.renderDashboard();
    showToast(`Batch "${trip.title}" submitted for review.`, "info");
  },

  cancelBatch(tripId) {
    if (!confirm("Are you sure you want to cancel this batch?")) return;
    State.trips = State.trips.filter(t => t.id !== tripId && t.slug !== tripId);
    State.saveTrips();
    UI.renderTrips();
    UI.renderDashboard();
    showToast("Batch cancelled successfully", "info");
  },

  // 6. Organiser KYC Modal
  openKycModal() {
    this.open("kycModal");
  },

  submitKyc() {
    const businessName = document.getElementById("kycBusinessName").value.trim();
    const gstin = document.getElementById("kycGstin").value.trim();
    Modals.close("kycModal");
    showToast(`Verification application submitted for ${businessName} (GST: ${gstin})`, "success");
  },

  // 7. Auth Modal
  openAuthModal() {
    this.open("authModal");
  },

  // 8. SOS Emergency Modal
  openSosModal(bookingRef) {
    this.open("sosModal");
  }
};

// ==========================================
// 6. UTILITIES & TOASTS
// ==========================================

function formatDate(dateStr) {
  if (!dateStr) return "TBD";
  try {
    const d = new Date(dateStr);
    return d.toLocaleDateString("en-IN", { month: "short", day: "numeric", year: "numeric" });
  } catch (e) {
    return dateStr;
  }
}

function escapeHtml(str) {
  if (!str) return "";
  return String(str)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#039;");
}

function showToast(message, type = "info") {
  const container = document.getElementById("toastContainer");
  if (!container) return;

  const toast = document.createElement("div");
  toast.className = `toast toast-${type}`;
  toast.textContent = message;

  container.appendChild(toast);

  setTimeout(() => {
    toast.style.opacity = "0";
    toast.style.transform = "translateX(20px)";
    toast.style.transition = "all 0.3s ease";
    setTimeout(() => toast.remove(), 300);
  }, 3500);
}

// Global hook for AI Travel Agent widget
window.Modals = Modals;
window.State = State;
window.UI = UI;

// ==========================================
// 7. BOOTSTRAP APP
// ==========================================

document.addEventListener("DOMContentLoaded", () => {
  State.init();
  UI.init();
});
