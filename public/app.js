(() => {
  const $ = id => document.getElementById(id);
  $("year").textContent = new Date().getFullYear();

  const cfg = window.WHIPSUB_CONFIG || {};
  const configured = Boolean(cfg.supabaseUrl && cfg.supabaseAnonKey && window.supabase);
  const client = configured ? window.supabase.createClient(cfg.supabaseUrl, cfg.supabaseAnonKey) : null;
  let mode = "login";
  let receiptRequest = 0;

  const serviceLabels = {
    airtime: "Airtime",
    data: "Data bundle",
    tv: "TV subscription",
    electricity: "Electricity",
    airtime_cash: "Airtime to cash"
  };

  function message(text, error=false) {
    $("authMessage").textContent = text;
    $("authMessage").style.color = error ? "#ff9a9a" : "#d8b56d";
  }
  function setMode(next) {
    mode = next;
    $("authTitle").textContent = next === "login" ? "Sign in" : "Create account";
    $("authSubmit").textContent = next === "login" ? "Sign in" : "Create account";
    $("nameWrap").hidden = next === "login";
    $("tabLogin").classList.toggle("active", next === "login");
    $("tabRegister").classList.toggle("active", next === "register");
    $("password").autocomplete = next === "login" ? "current-password" : "new-password";
    message("");
  }
  function openAuth(next="login") {
    setMode(next);
    $("authDialog").showModal();
  }
  $("authOpen").addEventListener("click", () => openAuth("login"));
  $("heroAuth").addEventListener("click", () => openAuth("register"));
  $("accountSignIn").addEventListener("click", () => openAuth("login"));
  $("tabLogin").addEventListener("click", () => setMode("login"));
  $("tabRegister").addEventListener("click", () => setMode("register"));

  function moneyFromKobo(value) {
    return new Intl.NumberFormat("en-NG", {
      style: "currency", currency: "NGN", maximumFractionDigits: 2
    }).format(Number(value) / 100);
  }
  function displayDate(value) {
    const date = new Date(value);
    return Number.isNaN(date.getTime()) ? "Date unavailable" :
      date.toLocaleString("en-NG", { dateStyle: "medium", timeStyle: "short" });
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
        <p class="receipt-number">${escapeHtml(receipt.receipt_number)}</p>
        <hr>
        <p><strong>Service:</strong> ${escapeHtml(service)}</p>
        <p><strong>Amount:</strong> ${escapeHtml(moneyFromKobo(receipt.amount_kobo))}</p>
        <p><strong>Customer reference:</strong> ${escapeHtml(receipt.customer_reference)}</p>
        <p><strong>Supplier reference:</strong> ${escapeHtml(receipt.supplier_reference)}</p>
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
    printWindow.document.write(`<!doctype html><html><head><meta charset="utf-8"><title>WhipSub receipt</title>
      <style>body{font:15px Arial,sans-serif;color:#171717;padding:32px}.receipt-print{max-width:620px;margin:auto}.receipt-brand{font-weight:900;letter-spacing:3px;color:#8a682c}.receipt-number{font-family:monospace;color:#555}hr{border:0;border-top:1px solid #ddd;margin:22px 0}p{line-height:1.6}@media print{body{padding:0}}</style>
      </head><body>${receiptMarkup(receipt)}</body></html>`);
    printWindow.document.close();
    printWindow.addEventListener("load", () => {
      printWindow.focus();
      printWindow.print();
    });
  }
  function renderReceipts(receipts) {
    const list = $("transactionList");
    list.replaceChildren();
    $("transactionEmpty").hidden = receipts.length > 0;
    list.hidden = receipts.length === 0;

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
      number.textContent = receipt.receipt_number;
      heading.append(title, number);

      const summary = document.createElement("p");
      summary.className = "receipt-summary";
      summary.textContent = moneyFromKobo(receipt.amount_kobo) + " · Delivered " + displayDate(receipt.delivered_at);

      const reference = document.createElement("p");
      reference.className = "receipt-reference";
      reference.textContent = "Supplier reference: " + receipt.supplier_reference;

      const actions = document.createElement("div");
      actions.className = "receipt-actions";
      const printButton = document.createElement("button");
      printButton.type = "button";
      printButton.className = "btn btn-outline";
      printButton.textContent = "Print / Save PDF";
      printButton.addEventListener("click", () => printReceipt(receipt));

      const share = document.createElement("a");
      share.className = "btn btn-outline";
      share.textContent = "Share on WhatsApp";
      share.target = "_blank";
      share.rel = "noopener noreferrer";
      const shareText = [
        "WhipSub delivery receipt: " + receipt.receipt_number,
        "Service: " + service,
        "Amount: " + moneyFromKobo(receipt.amount_kobo),
        "Delivered: " + displayDate(receipt.delivered_at)
      ].join("\\n");
      share.href = "https://wa.me/?text=" + encodeURIComponent(shareText);

      actions.append(printButton, share);
      card.append(heading, summary, reference, actions);
      list.append(card);
    });
  }

  async function loadReceipts(session) {
    const requestId = ++receiptRequest;
    if (!session || !client) {
      renderReceipts([]);
      $("transactionStatus").textContent = session
        ? "Receipt history is not connected."
        : "Sign in to view your delivered-service receipts.";
      return;
    }
    $("transactionStatus").textContent = "Loading verified delivery receipts…";
    const { data, error } = await client
      .from("customer_receipts")
      .select("receipt_number,service_type,amount_kobo,customer_reference,supplier_reference,delivered_at")
      .order("delivered_at", { ascending: false })
      .limit(20);

    if (requestId !== receiptRequest) return;
    if (error) {
      renderReceipts([]);
      $("transactionStatus").textContent =
        "Receipt history is awaiting the database migration and verified delivery integration.";
      return;
    }
    renderReceipts(data || []);
    $("transactionStatus").textContent = data?.length
      ? "Showing your latest verified supplier deliveries."
      : "No verified delivery receipts yet. Pending or failed orders will not appear as successful receipts.";
  }

  async function refreshSession() {
    if (!client) {
      $("accountState").textContent = "Account service not configured.";
      $("accountMessage").textContent = "Add your Supabase URL and anon key in public/config.js, then configure authentication.";
      $("walletBalance").textContent = "Not connected";
      await loadReceipts(null);
      return;
    }
    const { data: { session }, error } = await client.auth.getSession();
    if (error) $("accountState").textContent = error.message;
    if (session) {
      $("accountState").textContent = `Signed in as ${session.user.email}`;
      $("signOut").hidden = false;
      $("accountSignIn").hidden = true;
      $("walletBalance").textContent = "Wallet service not activated";
      const { data: profile } = await client.from("profiles").select("full_name").eq("id", session.user.id).maybeSingle();
      if (profile?.full_name) $("accountState").textContent = `${profile.full_name} — ${session.user.email}`;
      await loadReceipts(session);
    } else {
      $("accountState").textContent = "You are not signed in.";
      $("signOut").hidden = true;
      $("accountSignIn").hidden = false;
      $("walletBalance").textContent = "Sign in to view";
      await loadReceipts(null);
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
    message("Please wait…");
    try {
      if (mode === "register") {
        const fullName = $("fullName").value.trim();
        const { data, error } = await client.auth.signUp({
          email, password,
          options: { data: { full_name: fullName } }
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
      message(err.message || "Authentication failed.", true);
    } finally {
      $("authSubmit").disabled = false;
    }
  });

  $("signOut").addEventListener("click", async () => {
    if (!client) return;
    const { error } = await client.auth.signOut();
    if (error) $("accountState").textContent = error.message;
    await refreshSession();
  });

  if (client) client.auth.onAuthStateChange(() => refreshSession());
  refreshSession();

  if ("serviceWorker" in navigator && location.protocol.startsWith("http")) {
    window.addEventListener("load", () => navigator.serviceWorker.register("./sw.js").catch(() => {}));
  }
})();
