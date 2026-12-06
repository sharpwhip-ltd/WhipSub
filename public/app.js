(() => {
  const $ = id => document.getElementById(id);
  $("year").textContent = new Date().getFullYear();

  const cfg = window.WHIPSUB_CONFIG || {};
  const configured = Boolean(cfg.supabaseUrl && cfg.supabaseAnonKey && window.supabase);
  const client = configured ? window.supabase.createClient(cfg.supabaseUrl, cfg.supabaseAnonKey) : null;
  let mode = "login";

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

  async function refreshSession() {
    if (!client) {
      $("accountState").textContent = "Account service not configured.";
      $("accountMessage").textContent = "Add your Supabase URL and anon key in public/config.js, then configure authentication.";
      $("walletBalance").textContent = "Not connected";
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
    } else {
      $("accountState").textContent = "You are not signed in.";
      $("signOut").hidden = true;
      $("accountSignIn").hidden = false;
      $("walletBalance").textContent = "Sign in to view";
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
