export const SIGN_UP = Object.freeze({ CLOSED: "closed", OPEN: "open" });

const DAYS = { min: 1, max: 365, fallback: 30 };

const _state = { signUp: SIGN_UP.CLOSED, sessionDays: DAYS.fallback };

const _int = (value, { min, max, fallback }) => {
  const n = Math.round(Number(value));
  return Number.isFinite(n) && String(value ?? "").trim() !== "" ? Math.min(max, Math.max(min, n)) : fallback;
};

export const applySettings = (settings = {}) => {
  _state.signUp = settings.signUp === SIGN_UP.OPEN ? SIGN_UP.OPEN : SIGN_UP.CLOSED;
  _state.sessionDays = _int(settings.sessionDays, DAYS);
};

export const config = () => _state;

export const signUpOpen = () => _state.signUp === SIGN_UP.OPEN;

export const settingsSchema = [
  {
    key: "signUp",
    label: "Who can create an account",
    type: "select",
    options: [SIGN_UP.CLOSED, SIGN_UP.OPEN],
    optionLabels: ["Only you", "Anyone"],
    default: SIGN_UP.CLOSED,
    description:
      "Only you: sign in to degoog's settings, go back to the home page, then add accounts from the person button at the top right. Anyone: visitors can also create their own; turn on degoog's rate limit if the instance is public.",
  },
  {
    key: "sessionDays",
    label: "Stay signed in for (days)",
    type: "number",
    min: String(DAYS.min),
    max: String(DAYS.max),
    step: "1",
    default: String(DAYS.fallback),
    description: "After this many days, people sign in again. Applies to new sign-ins.",
    advanced: true,
  },
];
