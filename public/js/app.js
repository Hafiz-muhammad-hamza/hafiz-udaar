const $ = (s, e = document) => e.querySelector(s);
const view = $("#view");

const money = (n) => "Rs. " + Number(n || 0).toLocaleString("en-PK");

const esc = (s) =>
  String(s ?? "").replace(
    /[&<>"']/g,
    (c) =>
      ({
        "&": "&amp;",
        "<": "&lt;",
        ">": "&gt;",
        '"': "&quot;",
        "'": "&#39;",
      })[c],
  );

const today = () =>
  new Date().toLocaleDateString("en-CA", {
    timeZone: "Asia/Karachi",
  });

let authToken = sessionStorage.getItem("hbd-token") || "";
let isAuthenticated = false;

// ---------- API ----------
const api = async (url, o = {}) => {
  const headers = {
    "Content-Type": "application/json",
    ...(o.headers || {}),
  };

  if (authToken) {
    headers.Authorization = `Bearer ${authToken}`;
  }

  const r = await fetch("/api" + url, {
    method: o.method || "GET",
    headers,
    body: o.body ? JSON.stringify(o.body) : undefined,
  });

  const d = await r.json().catch(() => ({}));

  if (r.status === 401) {
    forceLock();

    throw new Error(d.error || "Session expire ho gaya. Dobara unlock karein");
  }

  if (!r.ok) {
    throw new Error(d.error || "Kuch masla ho gaya");
  }

  return d;
};

// ---------- LOCK SYSTEM ----------
function forceLock() {
  authToken = "";
  isAuthenticated = false;

  sessionStorage.removeItem("hbd-token");

  document.body.classList.add("is-locked");

  renderLockScreen();
}

function renderLockScreen() {
  let screen = $("#lockScreen");

  if (!screen) {
    screen = document.createElement("section");

    screen.id = "lockScreen";
    screen.className = "lock-screen";

    document.body.append(screen);
  }

  screen.innerHTML = `
        <div class="lock-card">

            <div class="lock-logo">
                <i class="fa-solid fa-book-open"></i>
            </div>

            <p class="lock-eyebrow">HAFIZ BOOK DEPO</p>

            <h1>Software Locked</h1>

            <p class="lock-description">
                Apna 6 se 12 digits ka security PIN enter karein.
            </p>

            <form id="unlockForm" class="lock-form">

                <label for="unlockCode">Security PIN</label>

                <input
                    id="unlockCode"
                    type="password"
                    inputmode="numeric"
                    autocomplete="current-password"
                    minlength="6"
                    maxlength="12"
                    placeholder="Enter your PIN"
                    required
                >

                <p
                    id="unlockError"
                    class="lock-error"
                    aria-live="polite"
                ></p>

                <button
                    class="btn lock-submit"
                    id="unlockBtn"
                    type="submit"
                >
                    <i class="fa-solid fa-lock-open"></i>
                    Unlock Software
                </button>

            </form>

            <small class="lock-foot">
                <i class="fa-solid fa-shield-halved"></i>
                Secure Admin Access
            </small>

        </div>
    `;

  const form = $("#unlockForm", screen);

  form.onsubmit = async (event) => {
    event.preventDefault();

    const code = $("#unlockCode", screen).value.trim();
    const error = $("#unlockError", screen);
    const button = $("#unlockBtn", screen);

    error.textContent = "";

    button.disabled = true;

    button.innerHTML = `
            <i class="fa-solid fa-spinner fa-spin"></i>
            Checking...
        `;

    try {
      const response = await fetch("/api/auth/unlock", {
        method: "POST",

        headers: {
          "Content-Type": "application/json",
        },

        body: JSON.stringify({ code }),
      });

      const data = await response.json().catch(() => ({}));

      if (!response.ok) {
        throw new Error(data.error || "PIN ghalat hai");
      }

      authToken = data.token;

      sessionStorage.setItem("hbd-token", authToken);

      isAuthenticated = true;

      document.body.classList.remove("is-locked");

      screen.remove();

      toast("Software unlock ho gaya");

      if (!location.hash) {
        location.hash = "#dashboard";
      }

      await route();
    } catch (error) {
      $("#unlockError", screen).textContent = error.message;

      $("#unlockCode", screen).value = "";

      $("#unlockCode", screen).focus();
    } finally {
      if (document.body.contains(screen)) {
        button.disabled = false;

        button.innerHTML = `
                    <i class="fa-solid fa-lock-open"></i>
                    Unlock Software
                `;
      }
    }
  };
}

// ---------- VERIFY LOGIN ----------
async function initAuth() {
  if (!authToken) {
    forceLock();

    return;
  }

  try {
    const response = await fetch("/api/auth/verify", {
      headers: {
        Authorization: `Bearer ${authToken}`,
      },
    });

    if (!response.ok) {
      throw new Error("Session invalid");
    }

    isAuthenticated = true;

    document.body.classList.remove("is-locked");

    $("#lockScreen")?.remove();

    await route();
  } catch {
    forceLock();
  }
}

// ---------- CHANGE SECURITY PIN ----------
function openLockSettings() {
  const dialog = $("#dlg");

  dialog.innerHTML = `

        <h3>
            <i class="fa-solid fa-shield-halved"></i>
            Lock Settings
        </h3>

        <p class="sub">
            Apna current PIN verify karke naya PIN set karein.
        </p>

        <div class="grid">

            <div class="full">
                <label for="currentPin">Current PIN</label>

                <input
                    id="currentPin"
                    type="password"
                    inputmode="numeric"
                    maxlength="12"
                    autocomplete="current-password"
                    placeholder="Purana PIN"
                >
            </div>

            <div class="full">
                <label for="newPin">New PIN</label>

                <input
                    id="newPin"
                    type="password"
                    inputmode="numeric"
                    minlength="6"
                    maxlength="12"
                    placeholder="Naya 6–12 digit PIN"
                >
            </div>

            <div class="full">
                <label for="confirmPin">Confirm New PIN</label>

                <input
                    id="confirmPin"
                    type="password"
                    inputmode="numeric"
                    minlength="6"
                    maxlength="12"
                    placeholder="Naya PIN dobara likhein"
                >
            </div>

        </div>

        <p
            id="pinChangeError"
            class="lock-error"
            aria-live="polite"
        ></p>

        <div class="lock-dialog-actions">

            <button class="btn ghost" id="pinCancel" type="button">
                Cancel
            </button>

            <button class="btn gold" id="pinSave" type="button">
                Save New PIN
            </button>

        </div>
    `;

  dialog.showModal();

  $("#pinCancel").onclick = () => dialog.close();

   $("#pinSave").onclick = async () => {

        const errorBox = $("#pinChangeError");

        errorBox.textContent = "";

        try {

            const currentCode = $("#currentPin").value.trim();
            const newCode = $("#newPin").value.trim();
            const confirmCode = $("#confirmPin").value.trim();

            if (!currentCode) {
                throw new Error("Purana PIN likhein");
            }

            if (!/^\d{6,12}$/.test(newCode)) {
                throw new Error(
                    "Naya PIN sirf numbers ka ho aur 6 se 12 digits ka ho"
                );
            }

            if (newCode !== confirmCode) {
                throw new Error("Dono naye PIN match nahi karte");
            }

            await api("/auth/change-code", {
                method: "PUT",
                body: { currentCode, newCode }
            });

            dialog.close();

            toast("Security PIN change ho gaya");

        } catch (e) {

            errorBox.textContent = e.message;
        }
    };
}

// ---------- HEADER SECURITY BUTTONS ----------
$("#lockSettingsBtn")?.addEventListener("click", openLockSettings);

$("#lockBtn")?.addEventListener("click", () => {
  if (confirm("Software ko lock karna hai?")) {
    forceLock();
  }
});

// ---------- TOAST ----------
function toast(m, bad) {
  const t = document.createElement("div");
  t.className = "toast" + (bad ? " bad" : "");
  t.textContent = m;
  const host = document.querySelector("dialog[open]") || document.body;
  host.append(t);
  setTimeout(() => t.remove(), 3200);
}

const guard =
  (fn) =>
  async (...a) => {
    try {
      await fn(...a);
    } catch (e) {
      toast(e.message, true);
    }
  };

// ---------- NAVIGATION & THEME ----------
const pages = [
  ["dashboard", "Dashboard", "fa-chart-pie"],
  ["udhaar", "Add Udhaar", "fa-hand-holding-dollar"],
  ["payment", "Receive Payment", "fa-money-bill-wave"],
  ["customers", "Customers", "fa-users"],
  ["transactions", "Transactions", "fa-list-ul"],
  ["reports", "Reports", "fa-file-lines"],
];

$("#nav").innerHTML = pages
  .map(
    (p) =>
      `<a href="#${p[0]}" data-p="${p[0]}">
                <i class="fa-solid ${p[2]}"></i>
                <span>${p[1].replace("Receive ", "").replace("Add ", "")}</span>
            </a>`,
  )
  .join("");

function setTheme(t) {
  document.documentElement.dataset.theme = t;

  localStorage.setItem("hbd-theme", t);

  $("#themeBtn").innerHTML =
    t === "dark"
      ? '<i class="fa-solid fa-sun"></i><span>Light mode</span>'
      : '<i class="fa-solid fa-moon"></i><span>Dark mode</span>';
}

const themeButton = $("#themeBtn");

if (themeButton) {
  themeButton.onclick = () =>
    setTheme(
      document.documentElement.dataset.theme === "dark" ? "light" : "dark",
    );
}

setTheme(localStorage.getItem("hbd-theme") || "light");

// ---------- ROUTER ----------
async function route() {
  const [p, id, act] = (location.hash.slice(1) || "dashboard").split("/");

  document.querySelectorAll("#nav a").forEach((a) => {
    a.classList.toggle(
      "on",
      a.dataset.p === (p === "ledger" ? "customers" : p),
    );
  });

  const fn =
    {
      dashboard,

      udhaar: () => txForm("Udhaar"),

      payment: () => txForm("Payment"),

      customers,

      ledger: () => ledger(id, act === "print"),

      transactions: () => txList(false),

      reports: () => txList(true),
    }[p] || dashboard;

  try {
    await fn();
  } catch (e) {
    view.innerHTML = `
            <div class="panel empty">
                ${esc(e.message)}
                <br>
                <small>Check karein MongoDB chal raha hai.</small>
            </div>
        `;
  }

  window.scrollTo(0, 0);
}

window.addEventListener("hashchange", () => {
  if (isAuthenticated) {
    route();
  }
});

// ---------- SHARED PIECES ----------
const cards = (t) => `
    <div class="cards">

        <div class="stat hero">
            <small>Total Udhaar</small>
            <h2>${money(t.udhaar)}</h2>
        </div>

        <div class="stat g">
            <small>Total Received</small>
            <h2>${money(t.received)}</h2>
        </div>

        <div class="stat r">
            <small>Remaining Udhaar</small>
            <h2>${money(t.remaining)}</h2>
        </div>

    </div>
`;

const nameList = (cs) =>
  `<datalist id="cl">
        ${cs.map((c) => `<option value="${esc(c.name)}">`).join("")}
    </datalist>`;

const txRow = (r, withCust, actions) =>
  `<tr>

        <td>
            ${r.date}
            <br>
            <small>${r.day}, ${r.time}</small>
        </td>

        ${
          withCust
            ? `<td>
                    <div class="cust-cell">

                        <a href="#ledger/${r.customer?._id}">
                            ${esc(r.customer?.name)}
                        </a>

                        ${
                          actions && r.customer
                            ? `<button
                                        class="btn sm ghost noprint"
                                        type="button"
                                        title="Customer ka naam change karein"
                                        data-editc="${r.customer._id}"
                                    >
                                        <i class="fa-solid fa-user-pen"></i>
                                    </button>`
                            : ""
                        }

                    </div>
                </td>`
            : ""
        }

        <td>
            <span class="badge ${r.type}">
                ${r.type}
            </span>
        </td>

        <td>
            ${esc(r.item) || "—"}
            ${r.notes ? `<br><small>${esc(r.notes)}</small>` : ""}
        </td>

        <td class="${r.type === "Udhaar" ? "neg" : "pos"}">
            ${r.type === "Udhaar" ? "+" : "−"}
            ${money(r.amount)}
        </td>

        ${
          actions
            ? `<td class="noprint">
                    <button class="btn sm ghost" data-edit="${r._id}">
                        <i class="fa-solid fa-pen"></i>
                    </button>

                    <button class="btn sm red" data-del="${r._id}">
                        <i class="fa-solid fa-trash"></i>
                    </button>
                </td>`
            : ""
        }

    </tr>`;

// ---------- CUSTOMER ADD / EDIT DIALOG ----------
// c = null  -> naya customer add hoga
// c = {...} -> maujooda customer ka naam / contact change hoga
function customerDialog(c, onDone) {
  const isNew = !c;

  const d = $("#dlg");

  d.innerHTML = `

        <h3>
            <i class="fa-solid ${isNew ? "fa-user-plus" : "fa-user-pen"}"></i>
            ${isNew ? "Add Customer" : "Edit Customer"}
        </h3>

        <div class="grid">

            <div class="full">
                <label for="cd_name">Customer name</label>

                <input
                    id="cd_name"
                    maxlength="80"
                    autocomplete="off"
                    placeholder="Naam likhein"
                    value="${esc(c?.name || "")}"
                >
            </div>

            <div class="full">
                <label for="cd_phone">Contact (optional)</label>

                <input
                    id="cd_phone"
                    inputmode="tel"
                    placeholder="03xx-xxxxxxx"
                    value="${esc(c?.phone || "")}"
                >
            </div>

        </div>

        <div style="margin-top:18px;display:flex;gap:10px;justify-content:flex-end">

            <button class="btn ghost" id="cd_x" type="button">
                Cancel
            </button>

            <button class="btn gold" id="cd_ok" type="button">
                <i class="fa-solid fa-floppy-disk"></i>
                ${isNew ? "Add Customer" : "Save changes"}
            </button>

        </div>
    `;

  d.showModal();

  $("#cd_name").focus();

  $("#cd_x").onclick = () => d.close();

  const save = guard(async () => {
    const name = $("#cd_name").value.trim();

    if (!name) {
      throw new Error("Customer ka naam likhein");
    }

    await api(isNew ? "/customers" : "/customers/" + c._id, {
      method: isNew ? "POST" : "PUT",

      body: {
        name,
        phone: $("#cd_phone").value.trim(),
      },
    });

    d.close();

    toast(
      isNew ? "Customer save ho gaya" : "Customer ki detail update ho gayi",
    );

    if (onDone) {
      await onDone();
    }
  });

  $("#cd_ok").onclick = save;

  d.querySelectorAll("input").forEach((i) => {
    i.onkeydown = (e) => {
      if (e.key === "Enter") {
        e.preventDefault();
        save();
      }
    };
  });
}

// ---------- BIND ACTIONS ----------
function bindActions(rows, reload) {
  // Customer ka naam change (transactions page)
  view.querySelectorAll("[data-editc]").forEach((b) => {
    b.onclick = () => {
      const row = rows.find((x) => x.customer?._id === b.dataset.editc);

      if (row?.customer) {
        customerDialog(row.customer, reload);
      }
    };
  });

  view.querySelectorAll("[data-del]").forEach((b) => {
    b.onclick = guard(async () => {
      if (!confirm("Yeh transaction delete karni hai?")) {
        return;
      }

      await api("/transactions/" + b.dataset.del, {
        method: "DELETE",
      });

      toast("Delete ho gayi");

      reload();
    });
  });

  view.querySelectorAll("[data-edit]").forEach((b) => {
    b.onclick = () => {
      const r = rows.find((x) => x._id === b.dataset.edit);

      const d = $("#dlg");

      d.innerHTML = `

                <h3 style="margin-bottom:14px">
                    Edit ${r.type}
                </h3>

                <div class="grid">

                    ${
                      r.type === "Udhaar"
                        ? `
                                <div class="full">
                                    <label>Item</label>
                                    <input id="e_item" value="${esc(r.item)}">
                                </div>
                            `
                        : ""
                    }

                    <div>
                        <label>Amount (PKR)</label>
                        <input
                            id="e_amt"
                            type="number"
                            min="1"
                            value="${r.amount}"
                        >
                    </div>

                    <div>
                        <label>Date</label>
                        <input
                            id="e_date"
                            type="date"
                            value="${r.date}"
                        >
                    </div>

                    <div class="full">
                        <label>Notes</label>
                        <input
                            id="e_notes"
                            value="${esc(r.notes)}"
                        >
                    </div>

                </div>

                <div style="margin-top:16px;display:flex;gap:10px;justify-content:flex-end">

                    <button class="btn ghost" id="e_x">
                        Cancel
                    </button>

                    <button class="btn" id="e_ok">
                        Save changes
                    </button>

                </div>
            `;

      d.showModal();

      $("#e_x").onclick = () => d.close();

      $("#e_ok").onclick = guard(async () => {
        await api("/transactions/" + r._id, {
          method: "PUT",

          body: {
            item: $("#e_item")?.value,

            amount: $("#e_amt").value,

            date: $("#e_date").value,

            notes: $("#e_notes").value,
          },
        });

        d.close();

        toast("Update ho gayi");

        reload();
      });
    };
  });
}

// ---------- DASHBOARD ----------
async function dashboard() {
  const t = await api("/dashboard");

  view.innerHTML = `

        <h1>Assalam o Alaikum</h1>

        <p class="sub">
            Hafiz Book Depo – udhaar ka khulasa
        </p>

        <div class="cards two">

            <div class="stat r">
                <small>Remaining Udhaar</small>
                <h2>${money(t.remaining)}</h2>
            </div>

            <div class="stat hero p">
                <small>Udhaar Lene Wale</small>

                <h2>
                    ${t.people}
                    ${t.people === 1 ? "shakhs" : "log"}
                </h2>
            </div>

        </div>

        <div class="panel">

            <div style="display:flex;gap:12px;flex-wrap:wrap">

                <a class="btn" href="#udhaar">
                    <i class="fa-solid fa-plus"></i>
                    Add Udhaar
                </a>

                <a class="btn gold" href="#payment">
                    <i class="fa-solid fa-money-bill-wave"></i>
                    Receive Payment
                </a>

                <a class="btn ghost" href="#customers">
                    <i class="fa-solid fa-users"></i>
                    Customers
                </a>

            </div>

        </div>
    `;
}

// ---------- UDHAAR & PAYMENT FORM ----------
async function txForm(type) {
  const cs = await api("/customers");

  const isU = type === "Udhaar";

  view.innerHTML = `

        <h1>
            ${isU ? "Add Udhaar" : "Receive Payment"}
        </h1>

        <p class="sub">
            ${
              isU
                ? "Naya ya purana customer – naam likhein ya list se chunein"
                : "Purane customer ko chunein aur payment likhein"
            }
        </p>

        <div class="panel">

            <div class="grid">

                ${nameList(cs)}

                <div class="full">

                    <label>Customer name</label>

                    <input
                        id="f_name"
                        list="cl"
                        autocomplete="off"
                        placeholder="Naam search karein..."
                    >

                    <div class="hint" id="f_hint"></div>

                </div>

                ${
                  isU
                    ? `
                            <div id="f_phw">

                                <label>
                                    Contact number (optional, sirf naye customer ke liye)
                                </label>

                                <input
                                    id="f_phone"
                                    placeholder="03xx-xxxxxxx"
                                >

                            </div>

                            <div>

                                <label>Item / saman</label>

                                <input
                                    id="f_item"
                                    placeholder="Copy, kitab, pen..."
                                >

                            </div>
                        `
                    : ""
                }

                <div>

                    <label>Amount (PKR)</label>

                    <input
                        id="f_amt"
                        type="number"
                        min="1"
                        step="1"
                    >

                </div>

                <div>

                    <label>Date</label>

                    <input
                        id="f_date"
                        type="date"
                        value="${today()}"
                    >

                </div>

                <div class="full">

                    <label>Notes (optional)</label>

                    <textarea id="f_notes" rows="2"></textarea>

                </div>

                <div class="full">

                    <button
                        class="btn ${isU ? "" : "gold"}"
                        id="f_save"
                    >
                        <i class="fa-solid fa-floppy-disk"></i>
                        ${isU ? "Save Udhaar" : "Save Payment"}
                    </button>

                </div>

            </div>

        </div>
    `;

  const find = () =>
    cs.find(
      (c) =>
        c.name.toLowerCase() ===
        $("#f_name").value.trim().replace(/\s+/g, " ").toLowerCase(),
    );

  $("#f_name").oninput = () => {
    const c = find();

    $("#f_hint").innerHTML = c
      ? `✔ Purana customer – baqaya: <b>${money(c.remaining)}</b>`
      : isU && $("#f_name").value.trim()
        ? "Naya customer save hoga"
        : "";

    if (isU) {
      $("#f_phw").style.display = c ? "none" : "";
    }
  };

  $("#f_save").onclick = guard(async () => {
    const body = {
      type,

      customerName: $("#f_name").value,

      amount: $("#f_amt").value,

      date: $("#f_date").value,

      notes: $("#f_notes").value,
    };

    if (isU) {
      body.item = $("#f_item").value;

      body.phone = $("#f_phone").value;
    }

    await api("/transactions", {
      method: "POST",
      body,
    });

    toast(isU ? "Udhaar save ho gaya" : "Payment save ho gayi");

    txForm(type);
  });
}

// ---------- CUSTOMERS ----------
async function customers() {
  view.innerHTML = `

        <h1>Customers</h1>

        <p class="sub">
            Har customer sirf ek dafa save hota hai. Naam ya contact change karne ke liye pen button dabayein.
        </p>

        <div class="panel">

            <div class="bar">

                <div>
                    <label>Naya customer</label>
                    <input id="c_name" placeholder="Naam">
                </div>

                <div>
                    <label>Contact (optional)</label>
                    <input id="c_phone" placeholder="03xx-xxxxxxx">
                </div>

                <button class="btn" id="c_add">
                    <i class="fa-solid fa-plus"></i>
                    Add
                </button>

            </div>

        </div>

        <div class="panel">

            <input
                id="c_q"
                placeholder="Customer search karein..."
                style="margin-bottom:14px"
            >

            <div class="tw" id="c_tbl"></div>

        </div>
    `;

  const load = guard(async () => {
    const cs = await api("/customers?q=" + encodeURIComponent($("#c_q").value));

    $("#c_tbl").innerHTML = cs.length
      ? `
                <table>

                    <tr>
                        <th>Name</th>
                        <th>Contact</th>
                        <th>Udhaar</th>
                        <th>Received</th>
                        <th>Remaining</th>
                        <th></th>
                    </tr>

                    ${cs
                      .map(
                        (c) => `

                            <tr>

                                <td>
                                    <b>${esc(c.name)}</b>
                                </td>

                                <td>
                                    ${esc(c.phone) || "—"}
                                </td>

                                <td>${money(c.udhaar)}</td>

                                <td>${money(c.received)}</td>

                                <td class="${c.remaining > 0 ? "neg" : "pos"}">
                                    ${money(c.remaining)}
                                </td>

                                <td style="white-space:nowrap">

                                    <button
                                        class="btn sm ghost"
                                        type="button"
                                        title="Naam / contact change karein"
                                        data-cedit="${c._id}"
                                    >
                                        <i class="fa-solid fa-user-pen"></i>
                                        Edit
                                    </button>

                                    <a
                                        class="btn sm"
                                        href="#ledger/${c._id}"
                                    >
                                        Ledger
                                    </a>

                                    <a
                                        class="btn sm gold"
                                        href="#ledger/${c._id}/print"
                                    >
                                        <i class="fa-solid fa-print"></i>
                                        Print
                                    </a>

                                </td>

                            </tr>

                        `,
                      )
                      .join("")}

                </table>
            `
      : '<div class="empty">Koi customer nahi mila</div>';

    $("#c_tbl")
      .querySelectorAll("[data-cedit]")
      .forEach((b) => {
        b.onclick = () => {
          const c = cs.find((x) => x._id === b.dataset.cedit);

          customerDialog(c, load);
        };
      });
  });

  $("#c_q").oninput = load;

  load();

  $("#c_add").onclick = guard(async () => {
    await api("/customers", {
      method: "POST",

      body: {
        name: $("#c_name").value,

        phone: $("#c_phone").value,
      },
    });

    toast("Customer save ho gaya");

    customers();
  });
}

// ---------- CUSTOMER LEDGER ----------
async function ledger(id, autoPrint) {
  const {
    customer: c,
    totals,
    transactions,
  } = await api(`/customers/${id}/ledger`);

  view.innerHTML = `

        <div class="pshow">

            <h2>Hafiz Book Depo</h2>

            <p>
                Customer Ledger –
                ${new Date().toLocaleDateString("en-GB")}
            </p>

        </div>

        <div class="row">

            <div>

                <h1>${esc(c.name)}</h1>

                <p class="sub" style="margin:0">
                    ${esc(c.phone) || "Contact number nahi"}
                </p>

            </div>

            <div
                class="noprint"
                style="display:flex;gap:10px;flex-wrap:wrap"
            >

                <a class="btn ghost" href="#customers">
                    Back
                </a>

                <button class="btn ghost" id="l_edit" type="button">
                    <i class="fa-solid fa-user-pen"></i>
                    Edit Customer
                </button>

                <button class="btn gold" onclick="print()">
                    <i class="fa-solid fa-print"></i>
                    Print Ledger
                </button>

            </div>

        </div>

        ${cards(totals)}

        <div class="panel">

            <h3>Ledger history</h3>

            <div class="tw">

                ${
                  transactions.length
                    ? `
                            <table>

                                <tr>
                                    <th>Date / Time</th>
                                    <th>Type</th>
                                    <th>Detail</th>
                                    <th>Amount</th>
                                    <th class="noprint"></th>
                                </tr>

                                ${transactions
                                  .map((r) => txRow(r, false, true))
                                  .join("")}

                            </table>
                        `
                    : '<div class="empty">Abhi koi transaction nahi</div>'
                }

            </div>

        </div>
    `;

  $("#l_edit").onclick = () => customerDialog(c, () => ledger(id));

  bindActions(transactions, () => ledger(id));

  if (autoPrint) {
    history.replaceState(null, "", "#ledger/" + id);

    setTimeout(() => window.print(), 500);
  }
}

// ---------- TRANSACTIONS & REPORTS ----------
async function txList(isReport) {
  view.innerHTML = `

        <div class="pshow">

            <h2>Hafiz Book Depo</h2>

            <p>
                Transaction Report –
                ${new Date().toLocaleDateString("en-GB")}
            </p>

        </div>

        <div class="row">

            <div>

                <h1>
                    ${isReport ? "Reports" : "Transactions"}
                </h1>

                <p class="sub" style="margin-bottom:0">
                    ${
                      isReport
                        ? "Filter lagayein, print karein ya CSV/Excel mein export karein"
                        : "Tamam udhaar aur payments. Customer ka naam change karne ke liye naam ke saath wala button dabayein."
                    }
                </p>

            </div>

            ${
              isReport
                ? ""
                : `<div class="noprint">

                            <button
                                class="btn gold"
                                id="t_addc"
                                type="button"
                            >
                                <i class="fa-solid fa-user-plus"></i>
                                Add Customer
                            </button>

                        </div>`
            }

        </div>

        <div id="t_tot"></div>

        <div class="panel">

            <div class="bar noprint">

                <div>
                    <label>Customer</label>
                    <input id="t_q" placeholder="Naam search">
                </div>

                <div>
                    <label>Type</label>

                    <select id="t_type">
                        <option value="">All</option>
                        <option>Udhaar</option>
                        <option>Payment</option>
                    </select>
                </div>

                <div>
                    <label>From</label>
                    <input id="t_from" type="date">
                </div>

                <div>
                    <label>To</label>
                    <input id="t_to" type="date">
                </div>

            </div>

            <div class="bar noprint">

                <button class="btn gold" onclick="print()">
                    <i class="fa-solid fa-print"></i>
                    Print
                </button>

                <a class="btn ghost" id="t_csv">
                    <i class="fa-solid fa-file-csv"></i>
                    Export CSV
                </a>

            </div>

            <div class="tw" id="t_tbl"></div>

        </div>
    `;

  const qs = () =>
    new URLSearchParams({
      q: $("#t_q").value,

      type: $("#t_type").value,

      from: $("#t_from").value,

      to: $("#t_to").value,
    }).toString();

  const load = guard(async () => {
    const { rows, totals } = await api("/reports?" + qs());

    // CSV EXPORT WITH AUTHENTICATION
    $("#t_csv").onclick = async (event) => {
      event.preventDefault();

      try {
        const response = await fetch("/api/reports?format=csv&" + qs(), {
          headers: {
            Authorization: `Bearer ${authToken}`,
          },
        });

        if (response.status === 401) {
          forceLock();

          throw new Error("Session expire ho gaya. Dobara unlock karein");
        }

        if (!response.ok) {
          throw new Error("CSV export nahi ho saka");
        }

        const blob = await response.blob();

        const url = URL.createObjectURL(blob);

        const a = document.createElement("a");

        a.href = url;

        a.download = "hafiz-book-depo-report.csv";

        document.body.append(a);

        a.click();

        a.remove();

        URL.revokeObjectURL(url);
      } catch (error) {
        toast(error.message, true);
      }
    };

    // TOTAL PEOPLE
    const peopleCount = new Set(
      rows.map((r) => r.customer?._id || r.customer?.name).filter(Boolean),
    ).size;

    // REPORT SUMMARY
    $("#t_tot").innerHTML = `

            <div class="cards two">

                <div class="stat hero p">

                    <small>Total People</small>

                    <h2>
                        ${peopleCount}
                        ${peopleCount === 1 ? "Person" : "People"}
                    </h2>

                </div>

                <div class="stat r">

                    <small>Remaining Udhaar</small>

                    <h2>${money(totals.remaining)}</h2>

                </div>

            </div>
        `;

    // TRANSACTION TABLE
    $("#t_tbl").innerHTML = rows.length
      ? `

                <table>

                    <tr>
                        <th>Date / Time</th>
                        <th>Customer</th>
                        <th>Type</th>
                        <th>Detail</th>
                        <th>Amount</th>

                        ${isReport ? "" : '<th class="noprint"></th>'}
                    </tr>

                    ${rows.map((r) => txRow(r, true, !isReport)).join("")}

                </table>

            `
      : '<div class="empty">Koi transaction nahi mili</div>';

    bindActions(rows, load);
  });

  ["t_q", "t_type", "t_from", "t_to"].forEach((i) => {
    $("#" + i).oninput = load;
  });

  // Transactions page par naya customer add karna
  $("#t_addc")?.addEventListener("click", () => customerDialog(null, load));

  load();
}

// ---------- START APPLICATION ----------
// Saved session ko verify kiye baghair Dashboard nahi khulega.

initAuth();
