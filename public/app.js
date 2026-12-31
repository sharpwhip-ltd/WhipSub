(() => {
  const $ = id => document.getElementById(id);

  let pendingConfirmation = null;
  function confirmAction({ title, description, confirmLabel = "Continue" }) {
    const dialog = $("actionConfirmDialog");
    if (!dialog || dialog.open || pendingConfirmation) return Promise.resolve(false);
    $("actionConfirmTitle").textContent = title;
    $("actionConfirmDescription").textContent = description;
    $("actionConfirmAccept").textContent = confirmLabel;
    return new Promise(resolve => {
      pendingConfirmation = resolve;
      dialog.returnValue = "";
      dialog.showModal();
    });
  }

  $("actionConfirmCancel").addEventListener("click", () => {
    if ($("actionConfirmDialog").open) $("actionConfirmDialog").close("cancel");
  });
  $("actionConfirmAccept").addEventListener("click", () => {
    if ($("actionConfirmDialog").open) $("actionConfirmDialog").close("confirm");
  });
  $("actionConfirmDialog").addEventListener("close", () => {
    const resolve = pendingConfirmation;
    pendingConfirmation = null;
    if (resolve) resolve($("actionConfirmDialog").returnValue === "confirm");
  });
  $("year").textContent = new Date().getFullYear();

  const cfg = window.WHIPSUB_CONFIG || {};
  const configured = Boolean(cfg.supabaseUrl && cfg.supabaseAnonKey && window.supabase);
  const client = configured ? window.supabase.createClient(cfg.supabaseUrl, cfg.supabaseAnonKey) : null;
  let mode = "login";
  let receiptRequest = 0;
  let receiptOffset = 0;
  let receiptHasMore = false;
  let receiptLoading = false;
  let referralRewardsRequest = 0;
  const receiptPageSize = 20;
  let accountActivityRequest = 0;
  let ownerRequest = 0;
  let sessionRequest = 0;
  let ownerMfaFactorId = null;
  let ownerMfaMode = "challenge";

  // Tab-local guest browsing is a convenience, not an authenticated identity
  // or server session. It never grants access to private data or actions.
  const guestSessionKey = "whipsub_guest_browse_v1";
  const guestIdleLimitMs = 30 * 60 * 1000;
  let guestExpiresAt = 0;
  let guestExpiryTimer = null;
  let guestLastActivityWrite = 0;
  const guestServerTokenKey = "whipsub_guest_server_token_v1";
  const guestServerRefreshIntervalMs = 10 * 60 * 1000;
  let guestServerToken = "";
  let guestServerExpiresAt = 0;
  let guestLastServerRefresh = 0;
  let guestServerRequest = 0;

  function readGuestExpiry() {
    try {
      const stored = Number(sessionStorage.getItem(guestSessionKey));
      if (Number.isFinite(stored) && stored > Date.now()) return stored;
      sessionStorage.removeItem(guestSessionKey);
    } catch {
      // If tab storage is blocked, browsing works in memory until page close.
    }
    return 0;
  }

  function writeGuestExpiry(value) {
    guestExpiresAt = value;
    try { sessionStorage.setItem(guestSessionKey, String(value)); } catch { /* Optional storage. */ }
    scheduleGuestExpiry();
    renderGuestBrowse();
  }

  function scheduleGuestExpiry() {
    if (guestExpiryTimer) window.clearTimeout(guestExpiryTimer);
    if (!guestExpiresAt) return;
    guestExpiryTimer = window.setTimeout(() => {
      if (guestExpiresAt <= Date.now()) {
        clearGuestBrowse("Your 30-minute guest browsing session has expired. You can continue viewing public pages or sign in.");
      } else scheduleGuestExpiry();
    }, Math.max(0, guestExpiresAt - Date.now()) + 50);
  }

  function clearGuestBrowse(messageText = "") {
    if (guestExpiryTimer) window.clearTimeout(guestExpiryTimer);
    guestExpiryTimer = null;
    guestExpiresAt = 0;
    guestServerToken = "";
    guestServerExpiresAt = 0;
    guestLastServerRefresh = 0;
    guestServerRequest++;
    try {
      sessionStorage.removeItem(guestSessionKey);
      sessionStorage.removeItem(guestServerTokenKey);
    } catch { /* Optional storage. */ }
    renderGuestBrowse(messageText);
  }

  function storeGuestServerToken(token, expiresAt) {
    guestServerToken = typeof token === "string" ? token : "";
    guestServerExpiresAt = Number.isFinite(Number(expiresAt)) ? Number(expiresAt) : 0;
    guestLastServerRefresh = Date.now();
    try {
      if (guestServerToken) sessionStorage.setItem(guestServerTokenKey, guestServerToken);
      else sessionStorage.removeItem(guestServerTokenKey);
    } catch { /* Optional storage. */ }
    renderGuestBrowse();
  }

  async function requestGuestServerSession(action) {
    if (!client) throw new Error("Guest session service is not connected.");
    const body = { action };
    if (action !== "start") {
      if (!guestServerToken) throw new Error("No server guest session is available.");
      body.token = guestServerToken;
    }
    const { data, error } = await client.functions.invoke("guest-session", { body });
    if (error) throw error;
    if (!data || typeof data.token !== "string" || !Number.isFinite(Number(data.expiresAt))) {
      throw new Error("Guest session response was incomplete.");
    }
    return { token: data.token, expiresAt: Number(data.expiresAt) };
  }

  async function startGuestServerSession() {
    const requestId = ++guestServerRequest;
    try {
      const session = await requestGuestServerSession("start");
      if (requestId !== guestServerRequest || !guestExpiresAt) return;
      storeGuestServerToken(session.token, session.expiresAt);
      $("guestBrowseStatus").textContent = "Guest browsing is active in this tab with a server-issued, public-only session. It expires after 30 minutes without activity.";
    } catch {
      if (requestId !== guestServerRequest || !guestExpiresAt) return;
      storeGuestServerToken("", 0);
      $("guestBrowseStatus").textContent = "Local-only guest browsing is active in this tab only. The server guest-session service is not available yet; no account or private data is accessed.";
    }
  }

  async function refreshGuestServerSession(force = false) {
    if (!guestServerToken || !client) return;
    const now = Date.now();
    if (!force && now - guestLastServerRefresh < guestServerRefreshIntervalMs) return;
    const requestId = ++guestServerRequest;
    try {
      const session = await requestGuestServerSession("refresh");
      if (requestId !== guestServerRequest || !guestExpiresAt) return;
      storeGuestServerToken(session.token, session.expiresAt);
      $("guestBrowseStatus").textContent = "Guest browsing is active in this tab with a refreshed server-issued, public-only session.";
    } catch {
      if (requestId !== guestServerRequest) return;
      storeGuestServerToken("", 0);
      $("guestBrowseStatus").textContent = "Guest browsing continues locally in this tab only. The server session could not be refreshed; no account or private data is accessed.";
    }
  }

  function renderGuestBrowse(messageText = "") {
    const panel = $("guestBrowsePanel");
    if (!panel) return;
    const signedIn = $("signOut") && !$("signOut").hidden;
    panel.hidden = Boolean(signedIn);
    if (panel.hidden) return;
    const active = guestExpiresAt > Date.now();
    $("startGuestBrowse").hidden = active;
    $("endGuestBrowse").hidden = !active;
    if (messageText) $("guestBrowseStatus").textContent = messageText;
    else if (active) {
      const expiry = new Date(guestExpiresAt).toLocaleTimeString("en-NG", { hour: "2-digit", minute: "2-digit" });
      $("guestBrowseStatus").textContent = (guestServerToken && guestServerExpiresAt > Date.now()
        ? "Server-issued, public-only guest browsing is active in this tab and expires around "
        : "Local-only guest browsing is active in this tab and expires around ") + expiry + " after 30 minutes without activity.";
    } else {
      $("guestBrowseStatus").textContent = "Browse public WhipSub pages as a guest for up to 30 minutes of inactivity. No account or personal details are collected for this browsing session.";
    }
  }

  function startGuestBrowse() {
    guestLastActivityWrite = Date.now();
    writeGuestExpiry(Date.now() + guestIdleLimitMs);
    void startGuestServerSession();
  }

  function recordGuestActivity() {
    if (!guestExpiresAt || guestExpiresAt <= Date.now()) return;
    const now = Date.now();
    if (now - guestLastActivityWrite < 15000) return;
    guestLastActivityWrite = now;
    writeGuestExpiry(now + guestIdleLimitMs);
    void refreshGuestServerSession();
  }

  $("startGuestBrowse").addEventListener("click", startGuestBrowse);
  $("endGuestBrowse").addEventListener("click", () => clearGuestBrowse("Your guest browsing session has ended. Public pages remain available."));
  ["pointerdown", "keydown", "touchstart", "scroll"].forEach(eventName => window.addEventListener(eventName, recordGuestActivity, { passive: true }));
  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState === "visible" && guestExpiresAt && guestExpiresAt <= Date.now()) {
      clearGuestBrowse("Your 30-minute guest browsing session has expired. You can continue viewing public pages or sign in.");
    }
  });
  guestExpiresAt = readGuestExpiry();
  try {
    guestServerToken = sessionStorage.getItem(guestServerTokenKey) || "";
  } catch { guestServerToken = ""; }
  scheduleGuestExpiry();
  if (guestExpiresAt && guestServerToken) void refreshGuestServerSession(true);


  const serviceLabels = {
    airtime: "Airtime",
    data: "Data bundle",
    tv: "TV subscription",
    electricity: "Electricity",
    airtime_cash: "Airtime to cash"
  };

  // Catalogue browsing only: every listed service remains unavailable until verified and enabled.
  const serviceSearch = $("serviceSearch");
  const serviceCards = [...document.querySelectorAll(".service-card[data-category]")];
  const serviceDetailPanel = $("serviceDetailPanel");
  const serviceDetailClose = $("serviceDetailClose");
  const serviceDetailTitle = $("serviceDetailTitle");
  const serviceDetailStatus = $("serviceDetailStatus");
  const serviceDetailDescription = $("serviceDetailDescription");
  const serviceDetailNote = $("serviceDetailNote");
  const serviceDetails = {"Airtime":["Coming soon","Top-ups for supported Nigerian mobile networks. Network, phone-number and amount checks will be required only after an approved supplier and secure checkout are ready.","No phone number or payment information is collected in this preview."],"Data bundles":["Read-only catalogue available","Browse supplier-listed data plans from supported networks together in one consistent catalogue. Search and network filters apply to the same complete supplier response.","Plan validity is shown only when supplied by VTUAgent. Selecting a plan does not place an order or charge an account."],"TV subscriptions":["Coming soon","TV provider and package coverage must be verified before this service can be enabled.","A future flow will need a supported provider and smartcard or IUC verification. No details are collected now."],"Electricity bills":["Coming soon","Electricity distribution-company coverage, meter validation and token delivery must be tested before activation.","A future flow will need a supported disco and meter verification. No meter details are collected now."],"Airtime to cash":["Not activated","No approved supplier, legal/policy process or secure payout workflow is configured.","No phone number, bank account or payout details are requested."],"Wallet & records":["Wallet inactive · records available","Verified account records and delivery receipts can be reviewed when available. Wallet funding, balances for spending and withdrawals are disabled.","No funds can be added, spent or withdrawn."],"Broadband subscriptions":["Supplier pending","Connectivity providers, plan coverage and fulfilment need independent verification.","No address or account details are collected."],"Gift cards":["Supplier pending","Only eligible gift cards from authorised sources can be considered after supplier and regional restrictions are verified.","No card codes or payment details are collected."],"Domains":["Supplier pending","Domain availability, registration terms, renewal pricing and ownership controls need a verified registrar integration.","No domain purchase or registration is available."],"Website hosting":["Supplier pending","Hosting packages, resource limits, renewal terms, support and provider reliability need verification.","No hosting order or payment is available."],"Business email":["Supplier pending","Mailbox providers, seat limits, domain verification and renewal terms need verification.","No email subscription or domain credentials are collected."],"Online learning":["Supplier pending","Learning platforms and subscription entitlements must be confirmed with authorised providers.","No course purchase or subscription is available."],"Exam services":["Authorisation pending","Any examination-related service must have explicit authorisation and a verified provider before it can be offered.","No exam PIN, voucher or candidate information is collected."],"Cloud storage":["Supplier pending","Storage providers, capacity, privacy, access recovery and renewal terms need verification.","No storage account or credentials are collected."],"Graphic design":["Workflow pending","A clear service scope, delivery process, revision policy and support workflow must be prepared before accepting requests.","No brief, files or payment are submitted through this preview."],"International airtime":["Supplier pending","Country, network coverage, currency handling and delivery confirmation need supplier verification.","No international top-up or payment is available."]};
  function openServiceDetails(card) {
    const title = card.querySelector("h3")?.textContent?.trim() || "";
    const info = serviceDetails[title];
    if (!info || !serviceDetailPanel) return;
    serviceDetailTitle.textContent = title;
    serviceDetailStatus.textContent = info[0];
    serviceDetailDescription.textContent = info[1];
    serviceDetailNote.textContent = info[2];
    serviceDetailPanel.hidden = false;
    serviceDetailClose.focus();
  }
  serviceCards.forEach(card => {
    const button = document.createElement("button");
    button.type = "button";
    button.className = "service-detail-button";
    button.textContent = "View service details";
    button.setAttribute("aria-controls", "serviceDetailPanel");
    button.addEventListener("click", () => openServiceDetails(card));
    card.append(button);
  });
  serviceDetailClose?.addEventListener("click", () => {
    serviceDetailPanel.hidden = true;
  });

  const serviceFilters = [...document.querySelectorAll("[data-service-filter]")];
  const serviceCount = $("serviceCount");
  const serviceEmpty = $("serviceEmpty");
  let activeServiceFilter = "all";

  function filterServices() {
    const query = serviceSearch.value.trim().toLocaleLowerCase();
    let visible = 0;
    serviceCards.forEach(card => {
      const matchesCategory = activeServiceFilter === "all" || card.dataset.category === activeServiceFilter;
      const matchesSearch = !query || card.textContent.toLocaleLowerCase().includes(query);
      const show = matchesCategory && matchesSearch;
      card.hidden = !show;
      if (show) visible += 1;
    });
    serviceCount.textContent = visible === serviceCards.length
      ? `Showing all ${visible} services`
      : `Showing ${visible} of ${serviceCards.length} services`;
    serviceEmpty.hidden = visible !== 0;
  }

  const dataCatalogueButton = $("loadDataCatalogue");
  const dataCatalogueStatus = $("dataCatalogueStatus");
  const dataCatalogueResults = $("dataCatalogueResults");
  const dataPlanControls = $("dataPlanControls");
  const dataPlanSearch = $("dataPlanSearch");
  const dataPlanFilters = $("dataPlanFilters");
  const dataPlanResultsCount = $("dataPlanResultsCount");
  const dataPlanEmpty = $("dataPlanEmpty");
  let currentDataPlans = [];
  let activeDataPlanNetwork = "all";

  function setDataCatalogueSession(session) {
    if (!dataCatalogueButton) return;
    dataCatalogueButton.disabled = !session;
    dataCatalogueButton.textContent = session ? "Load live data plans" : "Sign in to view supplier plans";
    if (!session && dataCatalogueStatus) {
      dataCatalogueStatus.textContent = "Sign in to your WhipSub account to request the read-only supplier catalogue.";
      currentDataPlans = [];
      activeDataPlanNetwork = "all";
      dataCatalogueResults.replaceChildren();
      dataPlanFilters.replaceChildren();
      dataPlanControls.hidden = true;
      dataPlanEmpty.hidden = true;
      dataPlanSearch.value = "";
    }
  }

  function applyDataPlanFilters() {
    const query = dataPlanSearch.value.trim().toLocaleLowerCase();
    let visible = 0;
    dataCatalogueResults.querySelectorAll(".data-plan-item").forEach(item => {
      const matchesNetwork = activeDataPlanNetwork === "all" || item.dataset.network === activeDataPlanNetwork;
      const matchesSearch = !query || item.dataset.search.includes(query);
      const show = matchesNetwork && matchesSearch;
      item.hidden = !show;
      if (show) visible += 1;
    });
    dataCatalogueResults.querySelectorAll(".data-plan-network").forEach(group => {
      group.hidden = !group.querySelector(".data-plan-item:not([hidden])");
    });
    dataPlanEmpty.hidden = visible !== 0;
    dataPlanResultsCount.textContent = `Showing ${visible} of ${currentDataPlans.length} active plans`;
  }

  function renderDataPlanFilters() {
    dataPlanFilters.replaceChildren();
    const networks = [...new Set(currentDataPlans.map(plan => String(plan.network || "Other network")))]
      .sort((a, b) => a.localeCompare(b));
    const choices = ["all", ...networks];
    choices.forEach(network => {
      const button = document.createElement("button");
      button.type = "button";
      button.className = "filter-chip" + (network === activeDataPlanNetwork ? " active" : "");
      button.dataset.planNetwork = network;
      button.setAttribute("aria-pressed", String(network === activeDataPlanNetwork));
      button.textContent = network === "all" ? `All networks (${currentDataPlans.length})` :
        `${network} (${currentDataPlans.filter(plan => String(plan.network || "Other network") === network).length})`;
      button.addEventListener("click", () => {
        activeDataPlanNetwork = network;
        renderDataPlanFilters();
        applyDataPlanFilters();
      });
      dataPlanFilters.append(button);
    });
  }


  function renderDataPlans(plans, diagnostics = {}) {
    currentDataPlans = Array.isArray(plans) ? plans : [];
    activeDataPlanNetwork = "all";
    dataCatalogueResults.replaceChildren();
    dataPlanFilters.replaceChildren();
    dataPlanSearch.value = "";
    dataPlanEmpty.hidden = true;
    if (!currentDataPlans.length) {
      dataPlanControls.hidden = true;
      dataCatalogueStatus.textContent = "VTUAgent responded, but no active data plans are currently available for this account.";
      return;
    }
    const groups = new Map();
    currentDataPlans.forEach(plan => {
      const network = String(plan.network || "Other network");
      if (!groups.has(network)) groups.set(network, []);
      groups.get(network).push(plan);
    });
    groups.forEach((networkPlans, network) => {
      const group = document.createElement("section");
      group.className = "data-plan-network";
      const heading = document.createElement("h3");
      heading.textContent = network;
      group.append(heading);
      const list = document.createElement("div");
      list.className = "data-plan-list";
      networkPlans.forEach(plan => {
        const item = document.createElement("article");
        item.className = "data-plan-item";
        item.dataset.network = network;
        item.dataset.search = [plan.plan_name, plan.name, plan.plan_id, plan.validity, plan.price, network].filter(value => value !== null && value !== undefined && String(value).trim() !== "").join(" ").toLocaleLowerCase();
        const details = document.createElement("div");
        const name = document.createElement("strong");
        name.textContent = String(plan.plan_name || plan.name || "Data plan");
        const validity = document.createElement("p");
        const validityText = typeof plan.validity === "string" ? plan.validity.trim() : "";
        validity.className = validityText ? "data-plan-validity" : "data-plan-validity data-plan-validity-missing";
        validity.textContent = validityText ? `Validity: ${validityText}` : "Validity not supplied by VTUAgent";
        details.append(name, validity);
        const price = document.createElement("strong");
        price.className = "data-plan-price";
        price.textContent = "₦" + String(plan.price);
        item.append(details, price);
        list.append(item);
      });
      group.append(list);
      dataCatalogueResults.append(group);
    });
    const supplied = Number.isInteger(diagnostics.validitySuppliedCount)
      ? diagnostics.validitySuppliedCount
      : currentDataPlans.filter(plan => typeof plan.validity === "string" && plan.validity.trim()).length;
    const missing = Number.isInteger(diagnostics.validityMissingCount)
      ? diagnostics.validityMissingCount
      : Math.max(0, currentDataPlans.length - supplied);
    const fieldTypes = diagnostics.validityFieldTypeCounts || {};
    const typeSummary = ["string", "number", "boolean", "object", "missing"]
      .filter(type => Number.isInteger(fieldTypes[type]) && fieldTypes[type] > 0)
      .map(type => `${type}: ${fieldTypes[type]}`)
      .join(", ");
    dataCatalogueStatus.textContent = `Connected to VTUAgent. ${currentDataPlans.length} active plans retrieved. Validity supplied for ${supplied}; missing for ${missing}.${typeSummary ? " Validity field types: " + typeSummary + "." : ""} Missing validity is not estimated; confirm it with VTUAgent. Read-only catalogue; purchases remain disabled.`;
    dataPlanControls.hidden = false;
    renderDataPlanFilters();
    applyDataPlanFilters();
  }

  if (dataCatalogueButton) {
    dataCatalogueButton.addEventListener("click", async () => {
      if (!client) {
        dataCatalogueStatus.textContent = "Supabase account service is not configured.";
        return;
      }
      dataCatalogueButton.disabled = true;
      dataCatalogueButton.textContent = "Checking supplier catalogue…";
      dataCatalogueStatus.textContent = "Checking your signed-in session and requesting the supplier catalogue. No purchase will be made.";
      dataCatalogueResults.replaceChildren();
      try {
        const { data: sessionData, error: sessionError } = await client.auth.getSession();
        if (sessionError) throw sessionError;
        if (!sessionData?.session) {
          dataCatalogueStatus.textContent = "Your session has expired. Sign in again before loading plans.";
          return;
        }
        const { data, error } = await client.functions.invoke("vtuagent-data-plans", { method: "GET" });
        if (error) {
          dataCatalogueStatus.textContent = "Catalogue request failed. Check the deployed function, its secret and the supplier response, then try again.";
          return;
        }
        if (!data || data.connected !== true || !Array.isArray(data.plans)) {
          dataCatalogueStatus.textContent = "The supplier returned an unexpected response. No plans have been enabled for purchase.";
          return;
        }
        renderDataPlans(data.plans, data);
      } catch {
        dataCatalogueStatus.textContent = "Could not complete the catalogue check. Please sign in again and retry.";
      } finally {
        // Session refresh can fail independently of the catalogue request. Keep the
        // control fail-closed and give the customer a clear recovery path.
        try {
          const { data: latest, error: latestSessionError } = await client.auth.getSession();
          if (latestSessionError) throw latestSessionError;
          setDataCatalogueSession(latest?.session || null);
        } catch {
          dataCatalogueButton.disabled = true;
          dataCatalogueButton.textContent = "Sign in to view supplier plans";
          dataCatalogueStatus.textContent = "Could not confirm your session. Sign in again before requesting supplier plans.";
          dataCatalogueResults.replaceChildren();
        }
      }
    });
  }

  dataPlanSearch.addEventListener("input", applyDataPlanFilters);
  serviceSearch.addEventListener("input", filterServices);
  serviceFilters.forEach(button => button.addEventListener("click", () => {
    activeServiceFilter = button.dataset.serviceFilter;
    serviceFilters.forEach(item => {
      const selected = item === button;
      item.classList.toggle("active", selected);
      item.setAttribute("aria-pressed", String(selected));
    });
    filterServices();
  }));
  filterServices();

  function message(text, error=false) {
    $("authMessage").textContent = text;
    $("authMessage").style.color = error ? "#ff9a9a" : "#d8b56d";
    $("authMessage").setAttribute("role", error ? "alert" : "status");
  }
  function authErrorMessage(error, fallback="Authentication could not be completed. Please try again.") {
    const code = String(error?.code || "").toLowerCase();
    const details = String(error?.message || "").toLowerCase();
    if (code === "invalid_credentials" || details.includes("invalid login credentials")) return "The email address or password is incorrect.";
    if (code === "email_not_confirmed" || details.includes("email not confirmed")) return "Please verify your email address before signing in.";
    if (code === "user_already_exists" || details.includes("user already registered")) return "An account may already exist for this email. Try signing in or resetting your password.";
    if (code === "weak_password" || details.includes("password should be") || details.includes("at least 8 characters")) return "Choose a stronger password with at least 8 characters.";
    if (details.includes("new passwords do not match")) return "The new passwords do not match. Check both fields and try again.";
    if (Number(error?.status) === 429 || /rate.?limit|too many requests/.test(details)) return "Too many attempts. Please wait a little before trying again.";
    return fallback;
  }
  function setMode(next) {
    mode = next;
    const recoveryMode = next === "forgot" || next === "updatePassword";
    const loginMode = next === "login";
    const registerMode = next === "register";
    $("authTitle").textContent = ({
      login: "Sign in",
      register: "Create account",
      forgot: "Reset your password",
      updatePassword: "Choose a new password"
    })[next];
    $("authSubmit").textContent = ({
      login: "Sign in",
      register: "Create account",
      forgot: "Send reset link",
      updatePassword: "Save new password"
    })[next];
    $("nameWrap").hidden = !registerMode;
    $("referralCodeWrap").hidden = !registerMode;
    $("passwordWrap").hidden = next === "forgot";
    $("password").required = next !== "forgot";
    $("confirmPasswordWrap").hidden = next !== "updatePassword";
    $("confirmPassword").required = next === "updatePassword";
    $("tabLogin").classList.toggle("active", loginMode);
    $("tabRegister").classList.toggle("active", registerMode);
    document.querySelector(".auth-tabs").hidden = recoveryMode;
    $("forgotPassword").hidden = !loginMode;
    $("resendSignupVerification").hidden = !loginMode;
    $("password").autocomplete = loginMode ? "current-password" : "new-password";
    message("");
  }
  function openAuth(next="login", audience="customer") {
    setMode(next);
    $("authContextLabel").textContent = audience === "owner" ? "OWNER & STAFF ACCESS" : "CUSTOMER ACCOUNT";
    $("authSecurityNote").hidden = audience !== "owner";
    $("authDialog").showModal();
  }
  // Owner sign-in uses the standard sign-in form; no public owner entry link is exposed.
  $("authDialog").addEventListener("close", () => {
    // A dismissed modal must not leave credentials or personal form data in hidden fields.
    $("password").value = "";
    $("confirmPassword").value = "";
    $("fullName").value = "";
  });
  $("authOpen").addEventListener("click", () => openAuth("login"));
  $("heroAuth").addEventListener("click", () => openAuth("register"));
  $("accountSignIn").addEventListener("click", () => openAuth("login"));
  $("tabLogin").addEventListener("click", () => setMode("login"));
  $("tabRegister").addEventListener("click", () => setMode("register"));

  function moneyFromKobo(value) {
    if (value === null || value === undefined || value === "") return "Amount unavailable";
    const amount = Number(value);
    if (!Number.isSafeInteger(amount)) return "Amount unavailable";
    return new Intl.NumberFormat("en-NG", {
      style: "currency", currency: "NGN", maximumFractionDigits: 2
    }).format(amount / 100);
  }
  function displayDate(value) {
    if (value === null || value === undefined || value === "") return "Date unavailable";
    const date = new Date(value);
    return Number.isNaN(date.getTime()) ? "Date unavailable" :
      date.toLocaleString("en-NG", { dateStyle: "medium", timeStyle: "short" });
  }
  function displayReportPeriod(value, options, fallback) {
    if (value === null || value === undefined || value === "") return fallback;
    const date = new Date(value);
    return Number.isNaN(date.getTime()) ? fallback : date.toLocaleDateString("en-NG", options);
  }
  function escapeHtml(value) {
    return String(value ?? "").replace(/[&<>"']/g, char => ({
      "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"
    })[char]);
  }
  function receiptMarkup(receipt) {
    const service = serviceLabels[receipt.service_type] || "Digital service";
    return `
      <article class="receipt-print">
        <p class="receipt-brand">WHIPSUB</p>
        <h1>Delivery receipt</h1>
        <p class="receipt-number">${escapeHtml(receipt.receipt_number ?? "Receipt number unavailable")}</p>
        <hr>
        <p><strong>Service:</strong> ${escapeHtml(service)}</p>
        <p><strong>Amount:</strong> ${escapeHtml(moneyFromKobo(receipt.amount_kobo))}</p>
        <p><strong>Customer reference:</strong> ${escapeHtml(receipt.customer_reference ?? "Not provided")}</p>
        <p><strong>Supplier reference:</strong> ${escapeHtml(receipt.supplier_reference ?? "Not provided")}</p>
        <p><strong>Delivered:</strong> ${escapeHtml(displayDate(receipt.delivered_at))}</p>
        <hr>
        <p>This receipt records a supplier delivery confirmed by WhipSub.</p>
      </article>`;
  }
  function printReceipt(receipt) {
    const printWindow = window.open("", "_blank");
    if (!printWindow) {
      $("transactionStatus").textContent = "Allow pop-ups to print or save this receipt as PDF.";
      return;
    }
    printWindow.opener = null;
    printWindow.addEventListener("load", () => {
      printWindow.focus();
      printWindow.print();
    });
    printWindow.document.write(`<!doctype html><html><head><meta charset="utf-8"><title>WhipSub receipt</title>
      <style>body{font:15px Arial,sans-serif;color:#171717;padding:32px}.receipt-print{max-width:620px;margin:auto}.receipt-brand{font-weight:900;letter-spacing:3px;color:#8a682c}.receipt-number{font-family:monospace;color:#555}hr{border:0;border-top:1px solid #ddd;margin:22px 0}p{line-height:1.6}@media print{body{padding:0}}</style>
      </head><body>${receiptMarkup(receipt)}</body></html>`);
    printWindow.document.close();
  }
  function renderReceipts(receipts, { append = false } = {}) {
    const list = $("transactionList");
    if (!append) list.replaceChildren();
    $("transactionEmpty").hidden = list.children.length + receipts.length > 0;
    list.hidden = list.children.length + receipts.length === 0;

    receipts.forEach(receipt => {
      const service = serviceLabels[receipt.service_type] || "Digital service";
      const card = document.createElement("article");
      card.className = "receipt-card";

      const heading = document.createElement("div");
      heading.className = "receipt-heading";
      const title = document.createElement("h3");
      title.textContent = service;
      const number = document.createElement("span");
      number.className = "receipt-number";
      number.textContent = receipt.receipt_number ?? "Receipt number unavailable";
      heading.append(title, number);

      const summary = document.createElement("p");
      summary.className = "receipt-summary";
      summary.textContent = moneyFromKobo(receipt.amount_kobo) + " · Delivered " + displayDate(receipt.delivered_at);

      const reference = document.createElement("p");
      reference.className = "receipt-reference";
      reference.textContent = "Supplier reference: " + (receipt.supplier_reference ?? "Not provided");

      const actions = document.createElement("div");
      actions.className = "receipt-actions";
      const printButton = document.createElement("button");
      printButton.type = "button";
      printButton.className = "btn btn-outline";
      printButton.textContent = "Print / Save PDF";
      printButton.setAttribute("aria-label", "Print or save receipt " + (receipt.receipt_number ?? "with unavailable number") + " as PDF");
      printButton.addEventListener("click", () => printReceipt(receipt));

      const share = document.createElement("a");
      share.className = "btn btn-outline";
      share.textContent = "Share on WhatsApp";
      share.setAttribute("aria-label", "Share receipt " + (receipt.receipt_number ?? "with unavailable number") + " on WhatsApp");
      share.target = "_blank";
      share.rel = "noopener noreferrer";
      const shareText = [
        "WhipSub delivery receipt: " + (receipt.receipt_number ?? "Receipt number unavailable"),
        "Service: " + service,
        "Amount: " + moneyFromKobo(receipt.amount_kobo),
        "Delivered: " + displayDate(receipt.delivered_at)
      ].join("\n");
      share.href = "https://wa.me/?text=" + encodeURIComponent(shareText);

      actions.append(printButton, share);
      card.append(heading, summary, reference, actions);
      list.append(card);
    });
  }

  async function loadReceipts(session, { append = false } = {}) {
    if (receiptLoading && session) return;
    const requestId = ++receiptRequest;
    if (!session || !client) {
      receiptLoading = false;
      receiptOffset = 0;
      receiptHasMore = false;
      renderReceipts([]);
      $("receiptHistoryMore").hidden = true;
      $("receiptHistoryMore").disabled = false;
      $("transactionStatus").textContent = session
        ? "Receipt history is not connected."
        : "Sign in to view your delivered-service receipts.";
      return;
    }

    receiptLoading = true;
    const offset = append ? receiptOffset : 0;
    const moreButton = $("receiptHistoryMore");
    moreButton.disabled = true;
    moreButton.textContent = append ? "Loading…" : "Load more receipts";
    $("transactionStatus").textContent = append
      ? "Loading more verified delivery receipts…"
      : "Loading verified delivery receipts…";
    try {
      const { data, error } = await client.from("customer_receipts")
        .select("receipt_number,service_type,amount_kobo,customer_reference,supplier_reference,delivered_at")
        .order("delivered_at", { ascending: false })
        .order("receipt_number", { ascending: false })
        .range(offset, offset + receiptPageSize);

      if (requestId !== receiptRequest) return;
      if (error) throw error;
      const rows = Array.isArray(data) ? data : [];
      const page = rows.slice(0, receiptPageSize);
      receiptHasMore = rows.length > receiptPageSize;
      receiptOffset = offset + page.length;
      renderReceipts(page, { append });
      moreButton.hidden = !receiptHasMore;
      moreButton.disabled = false;
      moreButton.textContent = "Load more receipts";
      const shown = receiptOffset;
      $("transactionStatus").textContent = shown
        ? "Showing " + shown + " verified delivery receipt" + (shown === 1 ? "" : "s") + (receiptHasMore ? ". More receipts are available." : ". You are viewing the latest available receipts.")
        : "No verified delivery receipts yet. Pending or failed orders will not appear as successful receipts.";
    } catch {
      if (requestId !== receiptRequest) return;
      if (!append) {
        receiptOffset = 0;
        receiptHasMore = false;
        renderReceipts([]);
      }
      moreButton.hidden = !receiptHasMore;
      moreButton.disabled = false;
      moreButton.textContent = "Load more receipts";
      $("transactionStatus").textContent = append
        ? "More receipts could not be loaded. Your displayed history is unchanged; try again."
        : "Receipt history could not be reached. Please try refreshing.";
    } finally {
      if (requestId === receiptRequest) receiptLoading = false;
    }
  }

  async function loadReferralRewards(session) {
    const requestId = ++referralRewardsRequest;
    const list = $("referralRewardList");
    const status = $("referralRewardsStatus");
    if (!session || !client) {
      list.replaceChildren();
      status.textContent = "Sign in with a verified email to view referral records.";
      return;
    }
    list.replaceChildren();
    status.textContent = "Loading your referral records…";
    try {
      const { data, error } = await client.from("referral_rewards")
        .select("amount_kobo,status,created_at")
        .eq("referrer_user_id", session.user.id)
        .order("created_at", { ascending: false })
        .limit(50);
      if (requestId !== referralRewardsRequest) return;
      if (error) throw error;
      const rows = Array.isArray(data) ? data : [];
      const labels = {
        pending: "Pending qualification",
        eligible: "Eligible · awaiting owner review",
        credited: "Recorded as credited",
        reversed: "Reversed"
      };
      rows.forEach(reward => {
        const item = document.createElement("article");
        item.className = "referral-reward-item";
        const amount = document.createElement("strong");
        amount.textContent = moneyFromKobo(reward.amount_kobo);
        const detail = document.createElement("span");
        detail.textContent = (labels[reward.status] || "Status unavailable") + " · " + displayDate(reward.created_at);
        item.append(amount, detail);
        list.append(item);
      });
      status.textContent = rows.length
        ? "Showing your latest " + rows.length + " referral record" + (rows.length === 1 ? "." : "s.")
        : "No referral rewards have been recorded yet. Sign-up alone does not qualify for a reward.";
    } catch {
      if (requestId !== referralRewardsRequest) return;
      list.replaceChildren();
      status.textContent = "Referral records could not be loaded. No reward or wallet balance has been changed.";
    }
  }

  async function loadAccountActivity(session, verified = false) {
    const requestId = ++accountActivityRequest;
    const list = $("accountActivityList");
    list.replaceChildren();
    if (!session || !client) {
      $("accountActivityStatus").textContent = "Sign in to view private account activity.";
      return;
    }
    $("accountActivityStatus").textContent = "Loading your recent account activity…";
    let receiptResult;
    let ticketResult = { data: [], error: null };
    try {
      receiptResult = await client.from("customer_receipts")
        .select("receipt_number,service_type,amount_kobo,delivered_at")
        .order("delivered_at", { ascending: false }).limit(20);
      if (verified) {
        ticketResult = await client.from("support_tickets")
          .select("subject,status,created_at")
          .order("created_at", { ascending: false }).limit(10);
      }
    } catch {
      if (requestId !== accountActivityRequest) return;
      $("accountActivityStatus").textContent = "Account activity could not be reached. Refresh and try again.";
      return;
    }
    if (requestId !== accountActivityRequest) return;
    if (receiptResult?.error && ticketResult.error) {
      $("accountActivityStatus").textContent = "Account activity is temporarily unavailable. Please try again later.";
      return;
    }
    const items = [];
    if (!receiptResult?.error) {
      (receiptResult?.data || []).forEach(receipt => {
        const service = serviceLabels[receipt.service_type] || "Digital service";
        items.push({
          kind: "delivery", timestamp: receipt.delivered_at,
          title: service + " delivery confirmed",
          detail: "Verified receipt " + (receipt.receipt_number || "number unavailable"),
          meta: moneyFromKobo(receipt.amount_kobo) + " · " + displayDate(receipt.delivered_at)
        });
      });
    }
    if (!ticketResult.error) {
      (ticketResult.data || []).forEach(ticket => {
        const state = String(ticket.status || "submitted").replace(/[_-]+/g, " ");
        items.push({
          kind: "support", timestamp: ticket.created_at,
          title: "Support request · " + state,
          detail: ticket.subject || "Support request",
          meta: "Submitted " + displayDate(ticket.created_at)
        });
      });
    }
    items.sort((left, right) => (Date.parse(right.timestamp || "") || 0) - (Date.parse(left.timestamp || "") || 0));
    items.slice(0, 20).forEach(item => {
      const card = document.createElement("article");
      card.className = "account-activity-item";
      card.dataset.activityType = item.kind;
      const marker = document.createElement("span");
      marker.className = "account-activity-marker";
      marker.setAttribute("aria-hidden", "true");
      marker.textContent = item.kind === "delivery" ? "✓" : "•";
      const content = document.createElement("div");
      content.className = "account-activity-content";
      const title = document.createElement("strong");
      title.textContent = item.title;
      const detail = document.createElement("p");
      detail.textContent = item.detail;
      const meta = document.createElement("small");
      meta.textContent = item.meta;
      content.append(title, detail, meta);
      card.append(marker, content);
      list.append(card);
    });
    if (!items.length) {
      const empty = document.createElement("p");
      empty.className = "account-activity-empty";
      empty.textContent = "No account activity has been recorded yet. Verified deliveries and support requests will appear here.";
      list.append(empty);
    }
    const sourceErrors = [receiptResult?.error, ticketResult.error].filter(Boolean).length;
    $("accountActivityStatus").textContent = sourceErrors
      ? "Showing available activity. Some account records could not be loaded."
      : "Showing your latest " + Math.min(items.length, 20) + " account update(s). Only your own records are shown.";
  }

  function formatKobo(value) {
    if (value === null || value === undefined || value === "") return "Amount unavailable";
    const amount = Number(value);
    if (!Number.isSafeInteger(amount)) return "Amount unavailable";
    return new Intl.NumberFormat("en-NG", {
      style: "currency", currency: "NGN", maximumFractionDigits: 2
    }).format(amount / 100);
  }
  function renderOwnerNotifications(rows) {
    const list = $("ownerNotificationList");
    list.replaceChildren();
    if (!rows?.length) {
      $("ownerNotificationStatus").textContent = "No owner notifications have been recorded.";
      return;
    }
    $("ownerNotificationStatus").textContent = "Showing the latest " + rows.length + " private notification(s).";
    rows.forEach(item => {
      const card = document.createElement("article");
      card.className = "owner-notification";
      const heading = document.createElement("div");
      heading.className = "owner-notification-heading";
      const title = document.createElement("strong");
      title.textContent = item.title;
      const status = document.createElement("span");
      status.className = item.verified ? "owner-verified" : "owner-unverified";
      status.textContent = item.verified ? "Verified source" : "Not verified";
      heading.append(title, status);
      const messageText = document.createElement("p");
      messageText.textContent = item.message;
      const meta = document.createElement("small");
      const parts = [String(item.category || "system").toUpperCase(), displayDate(item.created_at)];
      if (item.source_provider) parts.push(item.source_provider);
      if (item.amount_kobo !== null && item.amount_kobo !== undefined) parts.push(formatKobo(item.amount_kobo));
      meta.textContent = parts.join(" · ");
      card.append(heading, messageText, meta);
      list.append(card);
    });
  }
  function clearOwnerMfaSetup() {
    ownerMfaFactorId = null;
    ownerMfaMode = "challenge";
    $("ownerMfaSetup").hidden = true;
    $("ownerMfaManagement").hidden = true;
    $("ownerMfaFactorList").replaceChildren();
    $("ownerMfaFactorStatus").textContent = "Registered authenticators are hidden until MFA is verified.";
    $("ownerMfaEnrollment").hidden = true;
    $("ownerMfaQr").hidden = true;
    $("ownerMfaQr").removeAttribute("src");
    $("ownerMfaSecret").hidden = true;
    $("ownerMfaSecret").textContent = "";
    $("ownerMfaCode").value = "";
    $("ownerMfaEnroll").hidden = false;
    $("ownerMfaEnroll").disabled = false;
    $("ownerMfaEnroll").textContent = "Set up authenticator";
    $("ownerMfaVerify").disabled = false;
    $("ownerMfaMessage").textContent = "";
  }

  async function prepareOwnerMfa(requestId) {
    $("ownerMfaSetup").hidden = false;
    $("ownerMfaInstructions").textContent = "Checking the authenticator factors linked to this staff account…";
    $("ownerMfaMessage").textContent = "";
    $("ownerMfaEnroll").hidden = true;
    $("ownerMfaEnrollment").hidden = true;
    let factorResult;
    try {
      factorResult = await client.auth.mfa.listFactors();
    } catch {
      if (requestId !== ownerRequest) return;
      $("ownerMfaInstructions").textContent = "Authenticator setup could not be checked. Refresh the page before continuing.";
      return;
    }
    if (requestId !== ownerRequest) return;
    if (factorResult.error) {
      $("ownerMfaInstructions").textContent = "Authenticator setup could not be checked. Refresh the page before continuing.";
      return;
    }
    const totpFactors = Array.isArray(factorResult.data?.totp) ? factorResult.data.totp : [];
    const verifiedFactor = totpFactors.find(factor => factor.status === "verified");
    if (verifiedFactor?.id) {
      ownerMfaFactorId = verifiedFactor.id;
      ownerMfaMode = "challenge";
      $("ownerMfaInstructions").textContent = "Enter the current six-digit code from the authenticator already linked to this staff account.";
      $("ownerMfaEnrollment").hidden = false;
      $("ownerMfaQr").hidden = true;
      $("ownerMfaSecret").hidden = true;
      $("ownerMfaVerify").textContent = "Verify and continue";
      $("ownerMfaMessage").textContent = "The private workspace remains locked until the code is verified.";
      return;
    }
    const hasPendingFactor = totpFactors.some(factor => factor.status === "unverified");
    ownerMfaMode = "enroll";
    if (hasPendingFactor) {
      $("ownerMfaInstructions").textContent = "An unfinished authenticator setup was found, but its private setup key is no longer available. The authorised adult project administrator must clear that unverified factor through a trusted server-side process before a new setup can begin.";
      $("ownerMfaMessage").textContent = "For safety, this browser will not remove or replace authenticator factors.";
      return;
    }
    $("ownerMfaInstructions").textContent = "Set up an authenticator app on a device controlled by the adult account holder. Scan the QR code or enter the private setup key, then verify a current code.";
    $("ownerMfaEnroll").textContent = "Set up authenticator";
    $("ownerMfaEnroll").hidden = false;
    $("ownerMfaMessage").textContent = "Never share the QR code, setup key or one-time code with anyone.";
  }

  async function loadOwnerMfaFactors(requestId) {
    const section = $("ownerMfaManagement");
    const list = $("ownerMfaFactorList");
    const status = $("ownerMfaFactorStatus");
    section.hidden = false;
    list.replaceChildren();
    status.textContent = "Loading registered authenticators…";
    let result;
    try {
      result = await client.auth.mfa.listFactors();
    } catch {
      if (requestId === ownerRequest) status.textContent = "Registered authenticators could not be loaded.";
      return;
    }
    if (requestId !== ownerRequest) return;
    if (result.error) {
      status.textContent = "Registered authenticators could not be loaded.";
      return;
    }
    const verifiedFactors = (result.data?.totp || []).filter(factor => factor.status === "verified");
    if (!verifiedFactors.length) {
      status.textContent = "No verified authenticator is available. Keep the private workspace locked until setup is completed.";
      return;
    }
    status.textContent = verifiedFactors.length > 1
      ? "You may remove an authenticator only while at least one other verified factor remains."
      : "One verified authenticator is active. Add and verify a replacement before removing this one.";
    verifiedFactors.forEach(factor => {
      const item = document.createElement("li");
      item.className = "owner-mfa-factor-row";
      const name = document.createElement("span");
      name.textContent = factor.friendly_name || "Authenticator app";
      const state = document.createElement("span");
      state.textContent = "Verified";
      const remove = document.createElement("button");
      remove.type = "button";
      remove.className = "btn btn-secondary";
      remove.textContent = "Remove";
      remove.disabled = verifiedFactors.length <= 1;
      remove.addEventListener("click", async () => {
        if (verifiedFactors.length <= 1 || requestId !== ownerRequest) return;
        if (!(await confirmAction({ title: "Remove authenticator?", description: "At least one other verified authenticator must remain.", confirmLabel: "Remove authenticator" }))) return;
        remove.disabled = true;
        status.textContent = "Removing authenticator…";
        try {
          const { error } = await client.auth.mfa.unenroll({ factorId: factor.id });
          if (error) throw error;
        } catch {
          status.textContent = "The authenticator could not be removed. Your existing verified factors remain unchanged.";
          remove.disabled = false;
          return;
        }
        status.textContent = "Authenticator removed. Refreshing your security session…";
        const { error: refreshError } = await client.auth.refreshSession();
        if (refreshError) {
          status.textContent = "Authenticator removed. Sign out and sign in again to refresh your security session.";
          return;
        }
        await refreshSession();
      });
      item.append(name, state, remove);
      list.append(item);
    });
  }

  async function loadOwnerDashboard(session) {
    const requestId = ++ownerRequest;
    const panel = $("ownerDashboard");
    const nav = $("ownerNavLink");
    if (!panel || !nav) return;
    clearOwnerMfaSetup();
    panel.hidden = true;
    nav.hidden = true;
    $("ownerFinancialArea").hidden = true;
    $("ownerSupportQueue").hidden = true;
    $("ownerSupportQueueList").replaceChildren();
    $("ownerSupportQueueStatus").textContent = "Checking support access…";
    $("ownerRevenue").textContent = "—";
    $("ownerRefunds").textContent = "—";
    $("ownerCosts").textContent = "—";
    $("ownerProfit").textContent = "—";
    $("ownerBankCash").textContent = "—";
    $("ownerAvailableCash").textContent = "—";
    $("ownerReserves").textContent = "—";
    $("ownerProviderClearing").textContent = "—";
    $("ownerObligations").textContent = "—";
    $("ownerSupplierFunds").textContent = "—";
    // Clear every private list before checking the next session/role so stale
    // financial or notification data cannot survive an account or role change.
    $("ownerDailyActivity").replaceChildren();
    $("ownerMonthlyActivity").replaceChildren();
    $("ownerNotificationList").replaceChildren();
    $("ownerNotificationStatus").textContent = "Checking private notification access…";
    if (!session || !client) return;

    $("ownerDashboardStatus").textContent = "Checking private workspace permissions…";
    let roleResult;
    try {
      roleResult = await client.from("admin_users").select("role")
        .eq("user_id", session.user.id).maybeSingle();
    } catch {
      if (requestId !== ownerRequest) return;
      $("ownerDashboardStatus").textContent = "Private workspace access could not be checked.";
      return;
    }
    const { data: roleRow, error: roleError } = roleResult;
    if (requestId !== ownerRequest) return;
    if (roleError) {
      $("ownerDashboardStatus").textContent = "Private workspace access could not be checked.";
      $("accountMessage").textContent = "Owner access could not be verified. Refresh the page and try again.";
      return;
    }
    if (!roleRow || !["owner", "admin", "support", "finance"].includes(roleRow.role)) {
      $("accountMessage").textContent = "This account is not an authorised WhipSub staff account. The private workspace is restricted to approved staff.";
      return;
    }

    let assuranceResult;
    try {
      assuranceResult = await client.auth.mfa.getAuthenticatorAssuranceLevel();
    } catch {
      if (requestId !== ownerRequest) return;
      assuranceResult = { error: true };
    }
    if (requestId !== ownerRequest) return;
    if (assuranceResult?.error) {
      panel.hidden = false;
      nav.hidden = false;
      $("ownerDashboardStatus").textContent = "Multi-factor authentication status could not be verified. Private workspace data remains hidden.";
      $("ownerNotificationStatus").textContent = "Private notifications are hidden until multi-factor authentication is verified.";
      $("ownerNotificationList").replaceChildren();
      return;
    }
    if (assuranceResult?.data?.currentLevel !== "aal2") {
      panel.hidden = false;
      nav.hidden = false;
      $("ownerDashboardStatus").textContent = "Verified multi-factor authentication (AAL2) is required for staff access.";
      $("ownerNotificationStatus").textContent = "Private notifications are hidden until multi-factor authentication is verified.";
      $("ownerNotificationList").replaceChildren();
      await prepareOwnerMfa(requestId);
      return;
    }

    panel.hidden = false;
    nav.hidden = false;
    $("ownerDashboardStatus").textContent = "Signed in with authorised " + roleRow.role + " access and verified multi-factor authentication.";
    await loadOwnerMfaFactors(requestId);

    if (roleRow.role === "owner") {
      $("ownerDashboardStatus").textContent += " Financial figures are restricted to owner and finance roles.";
      let summaryResult, dailyResult, monthlyResult;
      try {
        [summaryResult, dailyResult, monthlyResult] = await Promise.all([
          client.from("owner_financial_summary").select("*").maybeSingle(),
          client.from("owner_financial_daily_summary").select("*").order("business_date", { ascending: false }).limit(7),
          client.from("owner_financial_monthly_summary").select("*").order("business_month", { ascending: false }).limit(12)
        ]);
      } catch {
        if (requestId !== ownerRequest) return;
        $("ownerDashboardStatus").textContent = "Financial reports could not be reached. Figures remain hidden until access is restored.";
        summaryResult = { error: true };
        dailyResult = { error: true };
        monthlyResult = { error: true };
      }
      if (requestId !== ownerRequest) return;
      if (summaryResult.error) {
        $("ownerDashboardStatus").textContent = "Financial reports are awaiting the reviewed database migration and reconciled ledger entries.";
      } else if (summaryResult.data) {
        $("ownerFinancialArea").hidden = false;
        const data = summaryResult.data;
        $("ownerRevenue").textContent = formatKobo(data.gross_service_revenue_kobo);
        $("ownerRefunds").textContent = formatKobo(data.refunds_and_reversals_kobo);
        $("ownerCosts").textContent = formatKobo(data.operating_and_supplier_costs_kobo);
        $("ownerProfit").textContent = formatKobo(data.net_income_kobo);
        $("ownerBankCash").textContent = formatKobo(data.settled_bank_cash_kobo);
        $("ownerAvailableCash").textContent = formatKobo(data.estimated_available_bank_cash_kobo);
        $("ownerReserves").textContent = formatKobo(data.restricted_reserve_kobo);
        $("ownerProviderClearing").textContent = formatKobo(data.provider_clearing_kobo);
        $("ownerObligations").textContent = formatKobo(data.outstanding_obligations_kobo);
        $("ownerSupplierFunds").textContent = formatKobo(data.supplier_prepaid_kobo);
      }
      const dailyList = $("ownerDailyActivity");
      dailyList.replaceChildren();
      if (dailyResult.error) {
        const note = document.createElement("p");
        note.className = "small-note";
        note.textContent = "Daily activity is not available until the ledger migration is applied.";
        dailyList.append(note);
      } else if (!dailyResult.data?.length) {
        const note = document.createElement("p");
        note.className = "small-note";
        note.textContent = "No posted financial activity yet.";
        dailyList.append(note);
      } else {
        dailyResult.data.forEach(day => {
          const row = document.createElement("div");
          row.className = "owner-daily-row";
          const date = document.createElement("strong");
          date.textContent = displayReportPeriod(day.business_date + "T00:00:00", { dateStyle: "medium" }, "Date unavailable");
          const figures = document.createElement("span");
          figures.textContent = "Revenue " + formatKobo(day.service_revenue_kobo) +
            " · Refunds " + formatKobo(day.refunds_kobo) +
            " · Expenses " + formatKobo(day.expenses_kobo) +
            " · Net profit " + formatKobo(day.net_profit_kobo);
          row.append(date, figures);
          dailyList.append(row);
        });
      }
      const monthlyList = $("ownerMonthlyActivity");
      monthlyList.replaceChildren();
      if (monthlyResult.error) {
        const note = document.createElement("p");
        note.className = "small-note";
        note.textContent = "Monthly activity is not available until the ledger migration is applied.";
        monthlyList.append(note);
      } else if (!monthlyResult.data?.length) {
        const note = document.createElement("p");
        note.className = "small-note";
        note.textContent = "No posted monthly financial activity yet.";
        monthlyList.append(note);
      } else {
        monthlyResult.data.forEach(month => {
          const row = document.createElement("div");
          row.className = "owner-daily-row";
          const date = document.createElement("strong");
          date.textContent = displayReportPeriod(month.business_month + "T00:00:00", { month: "long", year: "numeric" }, "Month unavailable");
          const figures = document.createElement("span");
          figures.textContent = "Revenue " + formatKobo(month.service_revenue_kobo) +
            " · Refunds " + formatKobo(month.refunds_kobo) +
            " · Expenses " + formatKobo(month.expenses_kobo) +
            " · Net profit " + formatKobo(month.net_profit_kobo);
          row.append(date, figures);
          monthlyList.append(row);
        });
      }
    } else {
      $("ownerDashboardStatus").textContent = "Authorised " + roleRow.role + " access with verified multi-factor authentication. Financial reports are limited to the designated owner account.";
    }

    if (["owner", "admin", "support"].includes(roleRow.role)) {
      $("ownerSupportQueue").hidden = false;
      $("ownerSupportQueueStatus").textContent = "Loading customer support requests…";
      let supportResult;
      try {
        supportResult = await client.from("support_tickets")
          .select("id,subject,message,status,created_at")
          .order("created_at", { ascending: false }).limit(30);
      } catch {
        if (requestId !== ownerRequest) return;
        $("ownerSupportQueueStatus").textContent = "Support requests could not be reached.";
        $("ownerSupportQueueList").replaceChildren();
        supportResult = { error: true };
      }
      if (requestId !== ownerRequest) return;
      if (supportResult.error) {
        $("ownerSupportQueueStatus").textContent = "Support requests could not be loaded. Refresh and try again.";
      } else {
        const tickets = supportResult.data || [];
        $("ownerSupportQueueStatus").textContent = tickets.length
          ? tickets.length + " recent support request(s). Staff replies are available to authorised AAL2 staff."
          : "No customer support requests have been submitted.";
        const list = $("ownerSupportQueueList");
        list.replaceChildren();
        let replies = [];
        if (tickets.length) {
          const replyResult = await client.from("support_ticket_replies")
            .select("ticket_id,message,created_at")
            .in("ticket_id", tickets.map(ticket => ticket.id))
            .order("created_at", { ascending: true });
          if (!replyResult.error) replies = replyResult.data || [];
        }
        tickets.forEach(ticket => {
          const card = document.createElement("article");
          card.className = "owner-notification";
          const title = document.createElement("strong");
          title.textContent = ticket.subject;
          const state = document.createElement("span");
          state.className = "tag";
          state.textContent = ticket.status === "open" ? "Open" : String(ticket.status || "Submitted");
          const body = document.createElement("p");
          body.textContent = ticket.message;
          const date = document.createElement("small");
          date.textContent = "Submitted " + displayDate(ticket.created_at);
          card.append(title, state, body, date);
          const ticketReplies = replies.filter(reply => reply.ticket_id === ticket.id);
          const replyList = document.createElement("div");
          replyList.className = "support-ticket-replies";
          const replyHeading = document.createElement("strong");
          replyHeading.textContent = ticketReplies.length ? "Reply history" : "No replies sent";
          replyList.append(replyHeading);
          ticketReplies.forEach(reply => {
            const replyItem = document.createElement("article");
            replyItem.className = "support-ticket-reply";
            const replyText = document.createElement("p");
            replyText.textContent = reply.message;
            const replyDate = document.createElement("small");
            replyDate.textContent = "Staff · " + displayDate(reply.created_at);
            replyItem.append(replyText, replyDate);
            replyList.append(replyItem);
          });
          const replyForm = document.createElement("form");
          replyForm.className = "support-staff-reply-form";
          replyForm.dataset.ticketId = ticket.id;
          const replyInput = document.createElement("textarea");
          replyInput.name = "reply";
          replyInput.rows = 3;
          replyInput.maxLength = 4000;
          replyInput.required = true;
          replyInput.setAttribute("aria-label", "Reply to " + ticket.subject);
          replyInput.placeholder = "Write a customer-safe reply (10–4,000 characters)";
          const replyButton = document.createElement("button");
          replyButton.className = "btn btn-outline";
          replyButton.type = "submit";
          replyButton.textContent = "Send staff reply";
          replyForm.append(replyInput, replyButton);
          card.append(replyList, replyForm);
          list.append(card);
        });
      }
    }

    let notificationResult;
    try {
      notificationResult = await client.from("owner_notifications")
        .select("category,severity,title,message,source_provider,verified,amount_kobo,created_at")
        .order("created_at", { ascending: false }).limit(20);
    } catch {
      if (requestId !== ownerRequest) return;
      $("ownerNotificationStatus").textContent = "Notifications could not be reached. Please refresh later.";
      $("ownerNotificationList").replaceChildren();
      return;
    }
    const { data: notifications, error: notificationError } = notificationResult;
    if (requestId !== ownerRequest) return;
    if (notificationError) {
      $("ownerNotificationStatus").textContent = "Notifications are awaiting the owner-access database migration.";
      $("ownerNotificationList").replaceChildren();
      return;
    }
    renderOwnerNotifications(notifications || []);
  }

  $("ownerSupportQueueList").addEventListener("submit", async event => {
    const form = event.target.closest("form.support-staff-reply-form");
    if (!form) return;
    event.preventDefault();
    const ticketId = form.dataset.ticketId;
    const input = form.elements.reply;
    const message = String(input?.value || "").trim();
    const button = form.querySelector("button[type=submit]");
    if (!ticketId || message.length < 10 || message.length > 4000 || !client) {
      $("ownerSupportQueueStatus").textContent = "Enter a reply of 10–4,000 characters.";
      return;
    }
    button.disabled = true;
    button.textContent = "Sending…";
    try {
      const { data: { session }, error: sessionError } = await client.auth.getSession();
      if (sessionError || !session) throw new Error("Sign in again before replying.");
      const assurance = await client.auth.mfa.getAuthenticatorAssuranceLevel();
      if (assurance.error || assurance.data?.currentLevel !== "aal2") {
        throw new Error("Verified staff multi-factor authentication is required.");
      }
      const { error } = await client.from("support_ticket_replies").insert({
        ticket_id: ticketId,
        author_user_id: session.user.id,
        message
      });
      if (error) throw new Error("The reply could not be sent. Check staff access and try again.");
      input.value = "";
      $("ownerSupportQueueStatus").textContent = "Staff reply sent and saved.";
      await loadOwnerDashboard(session);
    } catch (error) {
      $("ownerSupportQueueStatus").textContent = error.message || "The reply could not be sent.";
    } finally {
      button.disabled = false;
      button.textContent = "Send staff reply";
    }
  });

  let supportTicketRequest = 0;
  let supportTicketSession = null;
  let supportTicketVerified = false;

  function renderSupportTickets(tickets, replies = []) {
    const list = $("supportTicketList");
    const history = $("supportTicketHistory");
    list.replaceChildren();
    if (!tickets.length) {
      const empty = document.createElement("p");
      empty.className = "small-note";
      empty.textContent = "You have not submitted any support requests yet.";
      list.append(empty);
      history.hidden = false;
      return;
    }
    const statusLabels = {
      open: "Open",
      pending: "Pending",
      in_progress: "In progress",
      resolved: "Resolved",
      closed: "Closed"
    };
    tickets.forEach(ticket => {
      const card = document.createElement("article");
      card.className = "support-ticket-card";
      const heading = document.createElement("div");
      heading.className = "support-ticket-heading";
      const subject = document.createElement("strong");
      subject.textContent = ticket.subject;
      const status = document.createElement("span");
      status.className = "tag";
      status.textContent = statusLabels[ticket.status] || "Submitted";
      heading.append(subject, status);
      const body = document.createElement("p");
      body.textContent = ticket.message;
      const meta = document.createElement("div");
      meta.className = "support-ticket-meta";
      const reference = document.createElement("small");
      reference.textContent = ticket.id
        ? "Reference WS-" + String(ticket.id).slice(0, 8).toUpperCase()
        : "Reference unavailable";
      const date = document.createElement("small");
      date.textContent = "Submitted " + displayDate(ticket.created_at);
      meta.append(reference, date);
      card.append(heading, body, meta);
      const ticketReplies = replies.filter(reply => reply.ticket_id === ticket.id);
      const replyPanel = document.createElement("div");
      replyPanel.className = "support-ticket-replies";
      const replyHeading = document.createElement("strong");
      replyHeading.textContent = ticketReplies.length ? "Staff replies" : "No staff replies yet";
      replyPanel.append(replyHeading);
      ticketReplies.forEach(reply => {
        const replyItem = document.createElement("article");
        replyItem.className = "support-ticket-reply";
        const replyText = document.createElement("p");
        replyText.textContent = reply.message;
        const replyDate = document.createElement("small");
        replyDate.textContent = "Staff reply · " + displayDate(reply.created_at);
        replyItem.append(replyText, replyDate);
        replyPanel.append(replyItem);
      });
      card.append(replyPanel);
      list.append(card);
    });
    history.hidden = false;
  }

  async function loadSupportTickets(session, verified = false) {
    const requestId = ++supportTicketRequest;
    const form = $("supportTicketForm");
    const signIn = $("supportTicketSignIn");
    const status = $("supportTicketStatus");
    const history = $("supportTicketHistory");
    const refresh = $("refreshSupportTickets");
    supportTicketSession = session || null;
    supportTicketVerified = Boolean(session && verified && client);
    if (!supportTicketVerified) {
      form.hidden = true;
      history.hidden = true;
      refresh.hidden = true;
      signIn.hidden = false;
      status.textContent = session
        ? "Verify your email address before submitting a support request."
        : "Sign in and verify your email to contact support.";
      return;
    }
    signIn.hidden = true;
    form.hidden = false;
    history.hidden = false;
    refresh.hidden = false;
    refresh.disabled = true;
    refresh.textContent = "Refreshing…";
    status.textContent = "Loading your private support-request history…";
    let result;
    try {
      result = await client.from("support_tickets")
        .select("id,subject,message,status,created_at")
        .order("created_at", { ascending: false }).limit(10);
    } catch {
      if (requestId !== supportTicketRequest) return;
      refresh.disabled = false;
      refresh.textContent = "Refresh";
      status.textContent = "Your support history could not be loaded. You can still submit a new request.";
      return;
    }
    if (requestId !== supportTicketRequest) return;
    refresh.disabled = false;
    refresh.textContent = "Refresh";
    if (result.error) {
      status.textContent = "Your support history is temporarily unavailable. Please try again later.";
      return;
    }
    const tickets = result.data || [];
    let replies = [];
    if (tickets.length) {
      const replyResult = await client.from("support_ticket_replies")
        .select("ticket_id,message,created_at")
        .in("ticket_id", tickets.map(ticket => ticket.id))
        .order("created_at", { ascending: true });
      if (!replyResult.error) replies = replyResult.data || [];
    }
    renderSupportTickets(tickets, replies);
    status.textContent = "Your support requests and staff replies are private to your account. Showing up to 10 recent requests.";
  }

  $("refreshSupportTickets").addEventListener("click", () => {
    if (supportTicketVerified && supportTicketSession) {
      loadSupportTickets(supportTicketSession, true);
    }
  });

  function updateSupportCharacterCount(inputId, outputId, maximum) {
    const input = $(inputId);
    const output = $(outputId);
    const update = () => {
      output.textContent = input.value.length.toLocaleString() + " / " + maximum.toLocaleString() + " characters";
    };
    input.addEventListener("input", update);
    update();
  }

  updateSupportCharacterCount("supportTicketSubject", "supportSubjectCount", 120);
  updateSupportCharacterCount("supportTicketMessage", "supportMessageCount", 4000);

  let supportTicketSubmitting = false;
  $("supportTicketSignIn").addEventListener("click", () => openAuth("login"));
  $("supportTicketForm").addEventListener("submit", async event => {
    event.preventDefault();
    if (supportTicketSubmitting) return;
    const subject = $("supportTicketSubject").value.trim();
    const ticketMessage = $("supportTicketMessage").value.trim();
    const button = $("submitSupportTicket");
    if (subject.length < 3 || subject.length > 120 || ticketMessage.length < 10 || ticketMessage.length > 4000) {
      $("supportTicketStatus").textContent = "Enter a subject of 3–120 characters and a message of 10–4,000 characters.";
      return;
    }
    supportTicketSubmitting = true;
    button.disabled = true;
    button.textContent = "Sending…";
    $("supportTicketStatus").textContent = "Checking your verified account…";
    try {
      const { data: { session }, error: sessionError } = await client.auth.getSession();
      if (sessionError || !session) throw new Error("Please sign in again before contacting support.");
      const verified = Boolean(session.user.email_confirmed_at || session.user.confirmed_at);
      if (!verified) throw new Error("Verify your email address before submitting a support request.");
      const { error } = await client.from("support_tickets").insert({
        user_id: session.user.id,
        subject,
        message: ticketMessage,
        status: "open"
      });
      if (error) throw new Error("Your request could not be submitted. Please refresh and try again.");
      $("supportTicketSubject").value = "";
      $("supportTicketMessage").value = "";
      $("supportSubjectCount").textContent = "0 / 120 characters";
      $("supportMessageCount").textContent = "0 / 4,000 characters";
      $("supportTicketStatus").textContent = "Your support request has been submitted.";
      await loadSupportTickets(session, true);
    } catch (error) {
      $("supportTicketStatus").textContent = error.message || "Your support request could not be submitted.";
    } finally {
      supportTicketSubmitting = false;
      button.disabled = false;
      button.textContent = "Send support request";
    }
  });

  async function refreshSession() {
    const requestId = ++sessionRequest;
    $("referralArea").hidden = true;
    $("myReferralCode").textContent = "";
    $("referralCodeStatus").textContent = "";
    if (!client) {
      renderGuestBrowse();
      $("accountState").textContent = "Account service not configured.";
      $("profileForm").hidden = true;
      $("profileUnavailableNote").hidden = false;
      $("accountSecurityPanel").hidden = true;
      $("accountPasswordReset").hidden = true;
      $("requestAccountDeletion").hidden = true;
      $("accountEmail").textContent = "Account email unavailable.";
      $("accountVerification").textContent = "Account setup is not connected.";
      $("accountResendVerification").hidden = true;
      $("accountMessage").textContent = "Add your Supabase URL and publishable key in public/config.js, then configure authentication.";
      $("walletBalance").textContent = "Not connected";
      await loadReceipts(null);
      await loadReferralRewards(null);
      await loadAccountActivity(null, false);
      await loadSupportTickets(null, false);
      await loadOwnerDashboard(null);
      return;
    }
    let sessionResult;
    try {
      sessionResult = await client.auth.getSession();
    } catch {
      if (requestId !== sessionRequest) return;
      setDataCatalogueSession(null);
      $("referralArea").hidden = true;
      $("myReferralCode").textContent = "";
      $("profileFullName").value = "";
      $("accountDeletionStatus").textContent = "";
      $("guestBrowsePanel").hidden = true;
      $("accountState").textContent = "Sign-in status unavailable.";
      $("profileForm").hidden = true;
      $("profileUnavailableNote").hidden = true;
      $("accountSecurityPanel").hidden = true;
      $("accountPasswordReset").hidden = true;
      $("requestAccountDeletion").hidden = true;
      $("accountEmail").textContent = "Account details are hidden until sign-in status can be checked.";
      $("accountVerification").textContent = "Refresh the page before using account features.";
      $("accountResendVerification").hidden = true;
      $("signOut").hidden = true;
      $("accountSignIn").hidden = true;
      $("walletBalance").textContent = "Unavailable";
      $("accountMessage").textContent = "Your private account and receipt information has been hidden. Please refresh and try again.";
      await loadReceipts(null);
      await loadReferralRewards(null);
      await loadAccountActivity(null, false);
      await loadOwnerDashboard(null);
      return;
    }
    const { data: { session }, error } = sessionResult;
    if (requestId !== sessionRequest) return;
    if (error) {
      setDataCatalogueSession(null);
      $("referralArea").hidden = true;
      $("myReferralCode").textContent = "";
      $("profileFullName").value = "";
      $("accountDeletionStatus").textContent = "";
      $("profileForm").hidden = true;
      $("profileUnavailableNote").hidden = true;
      $("accountSecurityPanel").hidden = true;
      $("accountPasswordReset").hidden = true;
      $("requestAccountDeletion").hidden = true;
      $("guestBrowsePanel").hidden = true;
      $("accountState").textContent = "Sign-in status unavailable.";
      $("accountEmail").textContent = "Account details are hidden until sign-in status can be checked.";
      $("accountVerification").textContent = "Refresh the page before using account features.";
      $("accountResendVerification").hidden = true;
      $("signOut").hidden = true;
      $("accountSignIn").hidden = true;
      $("walletBalance").textContent = "Unavailable";
      $("accountMessage").textContent = "Your private account and receipt information has been hidden. Please refresh and try again.";
      await loadReceipts(null);
      await loadReferralRewards(null);
      await loadAccountActivity(null, false);
      await loadOwnerDashboard(null);
      return;
    }
    if (session) {
      clearGuestBrowse();
      $("guestBrowsePanel").hidden = true;
      const email = session.user.email || "Email unavailable";
      const verified = Boolean(session.user.email_confirmed_at || session.user.confirmed_at);
      setDataCatalogueSession(verified ? session : null);
      if (!verified && dataCatalogueButton) {
        dataCatalogueButton.textContent = "Verify email to view supplier plans";
        dataCatalogueStatus.textContent = "Verify your email address before requesting the supplier catalogue.";
      }
      $("accountState").textContent = "Signed in";
      $("accountStatusMark").textContent = verified ? "Verified account" : "Verify email";
      $("accountStatusMark").classList.toggle("is-verified", verified);
      $("accountSecurityPanel").hidden = false;
      $("accountPasswordReset").hidden = false;
      $("accountEmail").textContent = email;
      $("accountVerification").textContent = verified
        ? "Email address verified."
        : "Email not verified. Verify it before using account features.";
      $("accountResendVerification").hidden = verified;
      $("signOut").hidden = false;
      $("accountSignIn").hidden = true;
      $("walletBalance").textContent = "Not activated";
      let profileResult = null;
      if (verified) {
        try {
          profileResult = await client.from("profiles").select("full_name").eq("id", session.user.id).maybeSingle();
        } catch {
          if (requestId !== sessionRequest) return;
          $("accountMessage").textContent = "Your sign-in is active; profile details could not be loaded.";
        }
      } else {
        $("profileFullName").value = "";
      }
      if (requestId !== sessionRequest) return;
      $("profileForm").hidden = !verified || Boolean(profileResult?.error || !profileResult);
      $("profileUnavailableNote").hidden = verified && !$("profileForm").hidden;
      $("requestAccountDeletion").hidden = false;
      if (verified) {
        try {
          const { data: code, error: codeError } = await client.rpc("get_or_create_my_referral_code");
          if (!codeError && typeof code === "string" && /^[A-F0-9]{12}$/.test(code)) {
            $("myReferralCode").textContent = code;
            $("referralArea").hidden = false;
            $("referralCodeStatus").textContent = "Your code is ready to share.";
          } else {
            $("referralArea").hidden = true;
          }
        } catch {
          $("referralArea").hidden = true;
        }
      } else {
        $("referralArea").hidden = true;
      }
      if (profileResult?.data) {
        $("profileFullName").value = profileResult.data.full_name || "";
        if (profileResult.data.full_name) $("accountState").textContent = "Welcome, " + profileResult.data.full_name;
      }
      if (!verified) $("accountMessage").textContent = "Verify your email to unlock profile updates and supplier catalogue access. Account security settings remain available.";
      else if (!profileResult || profileResult.error) $("accountMessage").textContent = "Your sign-in is active; profile details could not be loaded.";
      else $("accountMessage").textContent = "You can update your profile name here. Wallet funding and withdrawals remain disabled.";
      await loadReceipts(session);
      await loadReferralRewards(verified ? session : null);
      await loadSupportTickets(session, verified);
      await loadAccountActivity(session, verified);
      await loadOwnerDashboard(session);
    } else {
      setDataCatalogueSession(null);
      $("accountState").textContent = "You are not signed in.";
      $("accountStatusMark").textContent = "Guest view";
      $("accountStatusMark").classList.remove("is-verified");
      $("accountSecurityPanel").hidden = true;
      $("accountPasswordReset").hidden = true;
      $("profileUnavailableNote").hidden = false;
      $("accountEmail").textContent = "Sign in to view your account email.";
      $("accountVerification").textContent = "Email verification is required for a complete account.";
      $("accountResendVerification").hidden = true;
      $("signOut").hidden = true;
      $("accountSignIn").hidden = false;
      renderGuestBrowse();
      $("profileForm").hidden = true;
      $("requestAccountDeletion").hidden = true;
      $("referralArea").hidden = true;
      $("myReferralCode").textContent = "";
      $("referralCodeStatus").textContent = "";
      $("profileFullName").value = "";
      $("accountDeletionStatus").textContent = "";
      $("walletBalance").textContent = "Not activated";
      await loadReceipts(null);
      await loadReferralRewards(null);
      await loadAccountActivity(null, false);
      await loadSupportTickets(null, false);
      await loadOwnerDashboard(null);
    }
  }

  async function resendVerificationEmail(email, feedbackTarget = "auth") {
    const report = (text, error = false) => {
      if (feedbackTarget === "account") {
        $("accountMessage").textContent = text;
        $("accountMessage").style.color = error ? "#ff9a9a" : "#d8b56d";
      } else message(text, error);
    };
    if (!client) {
      report("Account setup is not connected yet.", true);
      return;
    }
    const normalizedEmail = String(email || "").trim();
    if (!normalizedEmail) {
      report("Enter the email address used to create your account.", true);
      $("email").focus();
      return;
    }
    $("resendSignupVerification").disabled = true;
    $("accountResendVerification").disabled = true;
    report("Sending verification email…");
    try {
      const { error } = await client.auth.resend({ type: "signup", email: normalizedEmail });
      if (error) throw error;
      report("If this address has an unverified account, a new verification email will be sent. Check your inbox.");
      $("accountVerification").textContent = "Verification email requested. Check your inbox.";
    } catch (err) {
      report(authErrorMessage(err, "Could not request a verification email. Please try again later."), true);
    } finally {
      $("resendSignupVerification").disabled = false;
      $("accountResendVerification").disabled = false;
    }
  }

  $("authForm").addEventListener("submit", async event => {
    event.preventDefault();
    if (!client) {
      message("Account setup is not connected yet. Configure Supabase first.", true);
      return;
    }
    const email = $("email").value.trim();
    const password = $("password").value;
    $("authSubmit").disabled = true;
    $("authForm").setAttribute("aria-busy", "true");
    message("Please wait…");
    try {
      if (mode === "forgot") {
        const { error } = await client.auth.resetPasswordForEmail(email, {
          redirectTo: window.location.origin + window.location.pathname
        });
        if (error) throw error;
        message("If an account exists for that address, a password-reset link will be sent. Check your inbox.");
      } else if (mode === "updatePassword") {
        if (password.length < 8) throw new Error("Use at least 8 characters for your new password.");
        if (password !== $("confirmPassword").value) throw new Error("The new passwords do not match.");
        const { error } = await client.auth.updateUser({ password });
        if (error) throw error;
        $("authForm").reset();
        setMode("login");
        message("Your password has been updated. You can now sign in.");
      } else if (mode === "register") {
        const fullName = $("fullName").value.trim();
        const referralCode = $("referralCode").value.trim().toUpperCase();
        if (referralCode && !/^[A-F0-9]{12}$/.test(referralCode)) {
          throw new Error("Referral codes must contain exactly 12 letters or numbers from A to F.");
        }
        const { data, error } = await client.auth.signUp({
          email, password,
          options: { data: { full_name: fullName, referral_code: referralCode || null } }
        });
        if (error) throw error;
        message(data.session ? "Account created. You are signed in." : "Account created. Check your email to verify your address.");
      } else {
        const { error } = await client.auth.signInWithPassword({ email, password });
        if (error) throw error;
        message("Signed in successfully.");
      }
      await refreshSession();
    } catch (err) {
      message(authErrorMessage(err), true);
    } finally {
      $("password").value = "";
      $("confirmPassword").value = "";
      $("authSubmit").disabled = false;
      $("authForm").removeAttribute("aria-busy");
    }
  });

  $("ownerMfaEnroll").addEventListener("click", async () => {
    if (!client || $("ownerMfaSetup").hidden) return;
    const button = $("ownerMfaEnroll");
    button.disabled = true;
    $("ownerMfaMessage").textContent = "Preparing authenticator setup…";
    try {
      const factorResult = await client.auth.mfa.listFactors();
      if (factorResult.error) throw factorResult.error;
      if ((factorResult.data?.totp || []).some(factor => factor.status !== "verified")) {
        $("ownerMfaMessage").textContent = "An unfinished authenticator setup must be cleared by the authorised adult project administrator before restarting.";
        return;
      }
      const { data, error } = await client.auth.mfa.enroll({
        factorType: "totp",
        friendlyName: "WhipSub staff authenticator"
      });
      if (error) throw error;
      if (!data?.id || !data?.totp?.qr_code || !data?.totp?.secret) {
        throw new Error("Authenticator setup response was incomplete.");
      }
      ownerMfaFactorId = data.id;
      ownerMfaMode = "enroll";
      $("ownerMfaQr").src = data.totp.qr_code;
      $("ownerMfaQr").hidden = false;
      $("ownerMfaSecret").textContent = "Manual setup key: " + data.totp.secret + ". Keep this key private and remove it from view after verification.";
      $("ownerMfaSecret").hidden = false;
      $("ownerMfaInstructions").textContent = "Scan this QR code with an authenticator app, or enter the setup key manually. Then enter the current six-digit code below.";
      $("ownerMfaEnrollment").hidden = false;
      $("ownerMfaEnroll").hidden = true;
      $("ownerMfaVerify").textContent = "Verify and enable";
      $("ownerMfaMessage").textContent = "The QR code and setup key are sensitive. Do not share or screenshot them.";
    } catch {
      $("ownerMfaMessage").textContent = "Authenticator setup could not be started. Please refresh and try again.";
    } finally {
      button.disabled = false;
    }
  });

  $("ownerMfaVerify").addEventListener("click", async () => {
    if (!client || !ownerMfaFactorId || $("ownerMfaSetup").hidden) return;
    const code = $("ownerMfaCode").value.trim();
    if (!/^\d{6}$/.test(code)) {
      $("ownerMfaMessage").textContent = "Enter the six-digit code from your authenticator app.";
      $("ownerMfaCode").focus();
      return;
    }
    const button = $("ownerMfaVerify");
    button.disabled = true;
    $("ownerMfaMessage").textContent = "Verifying authenticator…";
    try {
      const { data: challenge, error: challengeError } = await client.auth.mfa.challenge({ factorId: ownerMfaFactorId });
      if (challengeError || !challenge?.id) throw challengeError || new Error("Challenge could not be created.");
      const { error: verifyError } = await client.auth.mfa.verify({
        factorId: ownerMfaFactorId,
        challengeId: challenge.id,
        code
      });
      if (verifyError) throw verifyError;
      clearOwnerMfaSetup();
      $("ownerDashboardStatus").textContent = "Authenticator verified. Checking private workspace access…";
      await refreshSession();
    } catch {
      $("ownerMfaCode").value = "";
      $("ownerMfaMessage").textContent = "The authenticator code could not be verified. Check the time on your device and try again.";
    } finally {
      button.disabled = false;
    }
  });

  $("signOut").addEventListener("click", async () => {
    if (!client) return;
    $("signOut").disabled = true;
    try {
      const { error } = await client.auth.signOut();
      if (error) throw error;
      await refreshSession();
    } catch (error) {
      $("accountMessage").textContent = authErrorMessage(error, "Could not sign out. Please try again.");
    } finally {
      $("signOut").disabled = false;
    }
  });

  $("forgotPassword").addEventListener("click", () => setMode("forgot"));
  $("resendSignupVerification").addEventListener("click", () => resendVerificationEmail($("email").value));
  $("accountResendVerification").addEventListener("click", async () => {
    if (!client) {
      $("accountMessage").textContent = "Account setup is not connected yet.";
      return;
    }
    try {
      const { data: { session }, error } = await client.auth.getSession();
      if (error) throw error;
      const email = session?.user?.email || "";
      if (!email) {
        $("accountMessage").textContent = "Please sign in again before requesting another verification email.";
        return;
      }
      await resendVerificationEmail(email, "account");
    } catch (error) {
      $("accountMessage").textContent = authErrorMessage(error, "Could not check your account. Refresh the page and try again.");
    }
  });
  $("refreshReceipts").addEventListener("click", async () => {
    if (!client) {
      $("transactionStatus").textContent = "Receipt history is not connected yet.";
      return;
    }
    $("refreshReceipts").disabled = true;
    $("refreshReceipts").textContent = "Refreshing…";
    try {
      const { data: { session }, error } = await client.auth.getSession();
      if (error) throw error;
      await loadReceipts(session);
      await loadAccountActivity(session, Boolean(session?.user?.email_confirmed_at || session?.user?.confirmed_at));
    } catch {
      $("transactionStatus").textContent = "Could not refresh receipt history. Please try again.";
    } finally {
      $("refreshReceipts").disabled = false;
      $("refreshReceipts").textContent = "Refresh history";
    }
  });

  $("receiptHistoryMore").addEventListener("click", async () => {
    if (!client || receiptLoading || !receiptHasMore) return;
    $("receiptHistoryMore").disabled = true;
    try {
      const { data: { session }, error } = await client.auth.getSession();
      if (error) throw error;
      await loadReceipts(session, { append: true });
    } catch {
      $("receiptHistoryMore").disabled = false;
      $("transactionStatus").textContent = "Could not load more receipt history. Please try again.";
    }
  });

  $("copyReferralCode").addEventListener("click", async () => {
    const code = $("myReferralCode").textContent.trim();
    if (!/^[A-F0-9]{12}$/.test(code)) return;
    try {
      await navigator.clipboard.writeText(code);
      $("referralCodeStatus").textContent = "Referral code copied.";
    } catch {
      $("referralCodeStatus").textContent = "Clipboard access is unavailable. Select the code above and copy it.";
    }
  });

  $("profileFullName").addEventListener("input", () => {
    $("profileFullName").removeAttribute("aria-invalid");
    $("profileNameError").hidden = true;
    $("profileNameError").textContent = "";
  });

  $("profileForm").addEventListener("submit", async event => {
    event.preventDefault();
    const name = $("profileFullName").value.trim();
    if (name.length < 2 || name.length > 80) {
      $("profileFullName").setAttribute("aria-invalid", "true");
      $("profileNameError").textContent = "Enter a name between 2 and 80 characters.";
      $("profileNameError").hidden = false;
      $("profileFullName").focus();
      return;
    }
    if (!client) {
      $("accountMessage").textContent = "Account service is not connected. Your profile was not changed.";
      return;
    }
    $("profileFullName").removeAttribute("aria-invalid");
    $("profileNameError").hidden = true;
    const button = $("saveProfile");
    button.disabled = true;
    button.setAttribute("aria-busy", "true");
    button.textContent = "Saving…";
    try {
      const { data: { session }, error: sessionError } = await client.auth.getSession();
      if (sessionError || !session) throw new Error("Please sign in again before saving your profile.");
      const { data, error } = await client.from("profiles")
        .update({ full_name: name, updated_at: new Date().toISOString() })
        .eq("id", session.user.id).select("id").maybeSingle();
      if (error || !data) throw new Error("Your profile could not be saved. Please refresh and try again.");
      $("accountState").textContent = "Welcome, " + name;
      $("accountMessage").textContent = "Your profile name has been updated.";
    } catch (error) {
      $("accountMessage").textContent = error.message || "Your profile could not be saved.";
    } finally {
      button.disabled = false;
      button.removeAttribute("aria-busy");
      button.textContent = "Save profile";
    }
  });

  let passwordResetInProgress = false;
  $("accountPasswordReset").addEventListener("click", async () => {
    if (!client || passwordResetInProgress) return;
    passwordResetInProgress = true;
    const button = $("accountPasswordReset");
    button.disabled = true;
    button.setAttribute("aria-busy", "true");
    $("accountSecurityStatus").textContent = "Requesting a secure password reset email…";
    try {
      const { data: { session }, error: sessionError } = await client.auth.getSession();
      if (sessionError || !session?.user?.email) {
        throw new Error("Your sign-in session could not be confirmed. Sign in again and retry.");
      }
      const { error } = await client.auth.resetPasswordForEmail(session.user.email, {
        redirectTo: window.location.origin + window.location.pathname
      });
      if (error) throw error;
      $("accountSecurityStatus").textContent = "If this account can receive a reset link, an email will be sent. Check your inbox and follow the private link.";
    } catch (error) {
      $("accountSecurityStatus").textContent = authErrorMessage(error, "The password reset email could not be requested. Please try again later.");
    } finally {
      passwordResetInProgress = false;
      button.disabled = false;
      button.removeAttribute("aria-busy");
    }
  });

  $("requestAccountDeletion").addEventListener("click", async () => {
    if (!client) {
      $("accountDeletionStatus").textContent = "Account service is not connected. No deletion request was submitted.";
      return;
    }
    if (!(await confirmAction({ title: "Request account deletion?", description: "This submits a request for review. Your account will not be deleted immediately. You may be contacted to confirm the request.", confirmLabel: "Submit deletion request" }))) return;
    const button = $("requestAccountDeletion");
    button.disabled = true;
    button.textContent = "Submitting…";
    try {
      const { data: { session }, error: sessionError } = await client.auth.getSession();
      if (sessionError || !session) throw new Error("Please sign in again before submitting this request.");
      const { data: existing, error: lookupError } = await client.from("account_deletion_requests")
        .select("id,status").eq("user_id", session.user.id)
        .in("status", ["requested", "reviewing"]).limit(1);
      if (lookupError) throw new Error("The request status could not be checked. Please try again later.");
      if (existing?.length) {
        $("accountDeletionStatus").textContent = "You already have an account-deletion request awaiting review.";
        button.hidden = true;
        return;
      }
      const { error } = await client.from("account_deletion_requests")
        .insert({ user_id: session.user.id, reason: "Customer requested account deletion from account settings." });
      if (error) throw new Error("Your request could not be submitted. Please try again later.");
      $("accountDeletionStatus").textContent = "Your deletion request has been submitted for review. Your account has not been deleted.";
      button.hidden = true;
    } catch (error) {
      $("accountDeletionStatus").textContent = error.message || "Could not submit your request.";
    } finally {
      button.disabled = false;
      button.textContent = "Request account deletion";
    }
  });

  if (client) client.auth.onAuthStateChange(event => {
    if (event === "PASSWORD_RECOVERY") {
      openAuth("updatePassword");
    } else if (["INITIAL_SESSION", "SIGNED_IN", "SIGNED_OUT", "TOKEN_REFRESHED", "USER_UPDATED"].includes(event)) {
      // Run session queries after the auth callback returns to avoid re-entering
      // Supabase Auth while its internal event/lock handling is still active.
      window.setTimeout(() => { void refreshSession(); }, 0);
    }
  });
  refreshSession();

  // PWA installation is user-initiated; offline mode is limited to the public app shell.
  const installButton = $("pwaInstallButton");
  const installStatus = $("pwaInstallStatus");
  const connectionNotice = $("connectionNotice");
  let deferredInstallPrompt = null;

  function updateConnectionNotice() {
    if (connectionNotice) connectionNotice.hidden = navigator.onLine;
  }

  updateConnectionNotice();
  window.addEventListener("online", updateConnectionNotice);
  window.addEventListener("offline", updateConnectionNotice);

  const alreadyInstalled = window.matchMedia?.("(display-mode: standalone)")?.matches ||
    navigator.standalone === true;
  if (alreadyInstalled && installButton) {
    installButton.hidden = true;
    if (installStatus) installStatus.textContent = "WhipSub is installed on this device.";
  }

  window.addEventListener("beforeinstallprompt", event => {
    event.preventDefault();
    deferredInstallPrompt = event;
    if (installButton) installButton.hidden = false;
  });

  if (installButton) installButton.addEventListener("click", async () => {
    if (alreadyInstalled) {
      if (installStatus) installStatus.textContent = "WhipSub is already installed on this device.";
      return;
    }
    if (!deferredInstallPrompt) {
      if (installStatus) installStatus.textContent =
        "To install, open your browser menu and choose Install app or Add to Home screen. The option depends on your browser and device.";
      return;
    }
    installButton.disabled = true;
    try {
      const promptEvent = deferredInstallPrompt;
      deferredInstallPrompt = null;
      await promptEvent.prompt();
      const choice = await promptEvent.userChoice;
      if (installStatus) installStatus.textContent = choice?.outcome === "accepted"
        ? "Installation accepted. Follow any remaining browser instructions."
        : "Installation was not completed. You can try again from the browser menu.";
    } catch {
      if (installStatus) installStatus.textContent =
        "The install prompt could not be opened. Use your browser menu to install WhipSub if available.";
    } finally {
      installButton.disabled = false;
    }
  });

  window.addEventListener("appinstalled", () => {
    deferredInstallPrompt = null;
    if (installButton) installButton.hidden = true;
    if (installStatus) installStatus.textContent = "WhipSub was installed on this device.";
  });

  if ("serviceWorker" in navigator && location.protocol.startsWith("http")) {
    const updateNotice = $("pwaUpdateNotice");
    const updateReload = $("pwaUpdateReload");
    const hadController = Boolean(navigator.serviceWorker.controller);
    let updateNoticeShown = false;

    // Keep an open page stable after an update; let the visitor choose when to refresh.
    navigator.serviceWorker.addEventListener("controllerchange", () => {
      if (!hadController || updateNoticeShown) return;
      updateNoticeShown = true;
      if (updateNotice) updateNotice.hidden = false;
    });

    if (updateReload) updateReload.addEventListener("click", () => window.location.reload());
    window.addEventListener("load", () => {
      navigator.serviceWorker.register("./sw.js").catch(() => {});
    });
  }
})();
