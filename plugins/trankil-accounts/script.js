const API = `/api/plugin/${__PLUGIN_ID__}`;
const NS = "trankil-accounts-slot";
const KIND = "accounts";
const OPEN_CLASS = "tk-acc-open";
const GEARS = "#nav-settings-top, #nav-settings-results";
const TITLE_ID = "tk-acc-title";
const TOO_MANY = 429;
const ERRORS = new Set(["bad-credentials", "bad-name", "bad-password", "busy", "closed", "full", "name-taken", "network", "no-account", "sign-in", "too-many"]);
const SVG = 'viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"';
const ICON_PERSON = `<svg width="20" height="20" ${SVG}><circle cx="12" cy="8" r="4"/><path d="M4.5 20.5a7.5 7.5 0 0 1 15 0"/></svg>`;
const ICON_CLOSE = `<svg width="16" height="16" ${SVG}><path d="M6 6l12 12M18 6 6 18"/></svg>`;

let _me = null;
let _asking = null;
let _dialog = null;
let _queued = false;

const _s = (key, vars) => t(`${NS}.client.${key}`, vars);

const _el = (tag, className = "", text = "", attrs = {}) => {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text) node.textContent = text;
  for (const [name, value] of Object.entries(attrs)) if (value !== false) node.setAttribute(name, value === true ? "" : value);
  return node;
};

const _errorCode = (status, data) => {
  if (ERRORS.has(data?.error)) return data.error;
  return status === TOO_MANY ? "too-many" : "failed";
};

const _errorText = ({ error, minutes }) => {
  if (error === "too-many") return _s("error.too-many", { n: minutes || 1 });
  return _s(`error.${error}`);
};

const _call = async (path, body) => {
  const init = body === undefined ? {} : { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) };
  try {
    const res = await fetch(`${API}${path}`, { credentials: "same-origin", ...init });
    const data = await res.json().catch(() => null);
    return res.ok && data?.ok ? data : { ok: false, error: _errorCode(res.status, data), minutes: data?.minutes };
  } catch {
    return { ok: false, error: "network" };
  }
};

const _loadMe = () => {
  _asking ??= _call("/me").then((data) => {
    if (data.ok) _me = data;
    else _asking = null;
    return data;
  });
  return _asking;
};

const _since = (created) => {
  const date = new Date(created);
  if (Number.isNaN(date.getTime())) return "";
  return _s("manage.since", { date: new Intl.DateTimeFormat(document.documentElement.lang || undefined, { dateStyle: "medium" }).format(date) });
};

const _button = (label, className, run) => {
  const button = _el("button", className, label, { type: "button" });
  button.addEventListener("click", () => run(button));
  return button;
};

const _field = ({ name, label, hint = "", type = "text", autocomplete = "off", focus = false }) => {
  const box = _el("label", "tk-acc-field");
  const line = _el("span", "tk-fld");
  line.append(_el("input", "", "", { name, type, autocomplete, required: true, autocapitalize: "none", spellcheck: "false", autofocus: focus }));
  box.append(_el("span", "tk-acc-label", label), line);
  if (hint) box.append(_el("span", "tk-m", hint));
  return box;
};

const _form = ({ fields, submit, run }) => {
  const form = _el("form", "tk-acc-form", "", { novalidate: true });
  const note = _el("p", "tk-acc-note", "", { role: "alert", hidden: true });
  const button = _el("button", "tk-btn", submit, { type: "submit" });
  form.append(...fields.map(_field), note, button);
  form.addEventListener("submit", async (event) => {
    event.preventDefault();
    if (button.disabled) return;
    button.disabled = true;
    note.hidden = true;
    const result = await run(Object.fromEntries(new FormData(form)));
    button.disabled = false;
    if (result.ok) return;
    note.textContent = _errorText(result);
    note.hidden = false;
  });
  return form;
};

const _reloadAfter = async (path, body) => {
  const result = await _call(path, body);
  if (result.ok) location.reload();
  return result;
};

const _nameField = (extra) => ({ name: "name", label: _s("field.name"), autocomplete: "username", ...extra });

const _signInView = () => {
  const form = _form({
    fields: [_nameField({ focus: true }), { name: "password", label: _s("field.password"), type: "password", autocomplete: "current-password" }],
    submit: _s("signIn.submit"),
    run: (values) => _reloadAfter("/sign-in", values),
  });
  const more = _me.signUp ? _button(_s("signIn.create"), "tk-chip", () => _show("signUp")) : _el("p", "tk-m", _s("signIn.ask"));
  return { title: _s("signIn.title"), nodes: [form, more, ...(_me.admin ? [_button(_s("manage.open"), "tk-chip", () => _show("manage"))] : [])] };
};

const _signUpView = () => ({
  title: _s("signUp.title"),
  nodes: [
    _form({
      fields: [
        _nameField({ focus: true, hint: _s("field.nameHint") }),
        { name: "password", label: _s("field.password"), type: "password", autocomplete: "new-password", hint: _s("field.passwordHint") },
      ],
      submit: _s("signUp.submit"),
      run: (values) => _reloadAfter("/sign-up", values),
    }),
    _button(_s("signUp.back"), "tk-chip", () => _show("signIn")),
  ],
});

const _accountView = () => {
  const password = _el("details", "tk-acc-more");
  password.append(
    _el("summary", "", _s("account.password")),
    _form({
      fields: [
        { name: "current", label: _s("field.current"), type: "password", autocomplete: "current-password" },
        { name: "next", label: _s("field.next"), type: "password", autocomplete: "new-password", hint: _s("field.passwordHint") },
      ],
      submit: _s("account.save"),
      run: (values) => _reloadAfter("/password", values),
    }),
  );
  const note = _el("p", "tk-acc-note", "", { role: "alert", hidden: true });
  const leave = async (button, everywhere) => {
    button.disabled = true;
    const result = await _reloadAfter("/sign-out", { everywhere });
    if (result.ok) return;
    button.disabled = false;
    note.textContent = _errorText(result);
    note.hidden = false;
  };
  const actions = _el("div", "tk-wrap");
  actions.append(
    _button(_s("account.signOut"), "tk-chip", (button) => leave(button, false)),
    _button(_s("account.everywhere"), "tk-chip", (button) => leave(button, true)),
    ...(_me.admin ? [_button(_s("manage.open"), "tk-chip", () => _show("manage"))] : []),
  );
  return { title: _me.user.name, nodes: [_el("p", "tk-m", _s("account.signedIn")), actions, note, password] };
};

const _deleteButton = (name, done) => {
  const button = _button(_s("manage.delete"), "tk-chip", async () => {
    if (!button.classList.contains("tk-acc-sure")) {
      button.classList.add("tk-acc-sure");
      button.textContent = _s("manage.sure", { name });
      return;
    }
    button.disabled = true;
    await done(await _call("/accounts/delete", { name }), _s("manage.deleted", { name }));
  });
  button.addEventListener("blur", () => {
    button.classList.remove("tk-acc-sure");
    button.textContent = _s("manage.delete");
  });
  return button;
};

const _accountRow = ({ name, created }, done) => {
  const row = _el("li", "tk-acc-row", "", { "data-name": name });
  const line = _el("div", "tk-row");
  const who = _el("div", "tk-acc-who");
  who.append(_el("strong", "", name), _el("span", "tk-m", _since(created)));
  const reset = _form({
    fields: [{ name: "password", label: _s("field.next"), hint: _s("manage.resetHint") }],
    submit: _s("account.save"),
    run: async ({ password }) => {
      const result = await _call("/accounts/password", { name, password });
      if (result.ok) await done(result, _s("manage.reset", { name }));
      return result;
    },
  });
  reset.hidden = true;
  const toggle = _button(_s("manage.newPassword"), "tk-chip", () => {
    reset.hidden = !reset.hidden;
    toggle.setAttribute("aria-expanded", reset.hidden ? "false" : "true");
    if (!reset.hidden) reset.querySelector("input").focus();
  });
  toggle.setAttribute("aria-expanded", "false");
  const actions = _el("div", "tk-wrap tk-acc-acts");
  actions.append(toggle, _deleteButton(name, done));
  line.append(who, actions);
  row.append(line, reset);
  return row;
};

const _manageView = () => {
  const status = _el("p", "tk-acc-status", "", { role: "status", hidden: true });
  const list = _el("ul", "tk-acc-list");
  const say = (text) => {
    status.textContent = text;
    status.hidden = !text;
  };
  const refresh = async () => {
    const result = await _call("/accounts");
    if (!result.ok) return say(_errorText(result));
    list.replaceChildren(...result.accounts.map((account) => _accountRow(account, done)));
    if (!result.accounts.length) list.append(_el("li", "tk-m", _s("manage.none")));
  };
  const done = async (result, text) => {
    await refresh();
    say(result.ok ? text : _errorText(result));
  };
  const add = _form({
    fields: [
      { name: "name", label: _s("field.name"), hint: _s("field.nameHint") },
      { name: "password", label: _s("manage.first"), hint: _s("manage.firstHint") },
    ],
    submit: _s("manage.add"),
    run: async (values) => {
      const result = await _call("/accounts", values);
      if (result.ok) {
        add.reset();
        await done(result, _s("manage.added", { name: result.name }));
      }
      return result;
    },
  });
  refresh();
  const back = _me.user ? _button(_s("manage.mine"), "tk-chip", () => _show("account")) : _button(_s("signIn.title"), "tk-chip", () => _show("signIn"));
  return { title: _s("manage.title"), nodes: [_el("p", "tk-m", _s("manage.why")), list, status, _el("h3", "tk-lab", _s("manage.new")), add, back] };
};

const VIEWS = Object.freeze({ signIn: _signInView, signUp: _signUpView, account: _accountView, manage: _manageView });

const _firstView = () => {
  if (_me.user) return "account";
  return _me.admin ? "manage" : "signIn";
};

const _frame = (title, nodes) => {
  const card = _el("section", "tk-w", "", { "data-tk": KIND });
  const head = _el("div", "tk-acc-head");
  const close = _button("", "tk-ib", () => _dialog.close());
  close.innerHTML = ICON_CLOSE;
  close.setAttribute("aria-label", _s("close"));
  head.append(_el("h2", "tk-h", title, { id: TITLE_ID }), close);
  card.append(head, ...nodes);
  return card;
};

function _show(name) {
  const { title, nodes } = VIEWS[name]();
  _dialog.replaceChildren(_frame(title, nodes));
  _dialog.querySelector("[autofocus]")?.focus();
}

function _ensureDialog() {
  if (_dialog?.isConnected) return;
  _dialog = _el("dialog", "tk-acc-dialog", "", { "aria-labelledby": TITLE_ID });
  _dialog.addEventListener("click", (event) => {
    if (event.target === _dialog) _dialog.close();
  });
  document.body.append(_dialog);
}

async function _open() {
  const data = await _loadMe();
  _ensureDialog();
  if (data.ok) _show(_firstView());
  else _dialog.replaceChildren(_frame(_s("signIn.title"), [_el("p", "tk-acc-note", _errorText(data), { role: "alert" })]));
  if (!_dialog.open) _dialog.showModal();
}

function _paint(button) {
  const name = _me?.user?.name || "";
  const label = name ? _s("openAs", { name }) : _s("open");
  if (button.getAttribute("aria-label") === label) return;
  button.setAttribute("aria-label", label);
  button.title = label;
  if (name) button.replaceChildren(_el("span", "tk-acc-initial", name[0].toUpperCase(), { "aria-hidden": "true" }));
  else button.innerHTML = ICON_PERSON;
}

function _repaint() {
  for (const button of document.querySelectorAll(`.${OPEN_CLASS}`)) _paint(button);
}

function _place() {
  _queued = false;
  for (const gear of document.querySelectorAll(GEARS)) {
    let button = gear.previousElementSibling;
    if (!button?.classList.contains(OPEN_CLASS)) {
      button = _button("", `${OPEN_CLASS} tk-icon-btn`, _open);
      gear.before(button);
      _loadMe().then(_repaint);
    }
    _paint(button);
  }
}

function _queue() {
  if (_queued) return;
  _queued = true;
  queueMicrotask(_place);
}

function _start() {
  new MutationObserver(_queue).observe(document.body, { childList: true, subtree: true });
  _place();
}

if (typeof document !== "undefined") _start();
