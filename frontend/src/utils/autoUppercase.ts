/**
 * Site-wide rule: what people type into text boxes is turned into UPPERCASE as they type.
 *
 * Left exactly as typed (case matters or must stay lowercase):
 *  - email, password, number, phone, URL, date/time and search fields (by input type / inputMode)
 *  - usernames, one-time codes, emails (by autocomplete)
 *  - fields whose placeholder / name / id / label mention email, @, a link, Drive, username,
 *    password, code, OTP or search
 *  - any text that already looks like a link or an email (starts with http / www., or contains @)
 *  - anything inside an element with the attribute  data-keep-case  (manual opt-out)
 *
 * Dropdowns (<select>) are never touched, so values the server checks exactly
 * (e.g. "Interview", "Employed") keep working.
 *
 * How: a capture-phase "input" listener on the document runs before React's own listener,
 * rewrites the value with the native setter (so React still sees a change and fires onChange
 * with the uppercase text), and keeps the cursor where it was.
 */

const SKIP_TYPES = new Set([
  "email", "password", "number", "tel", "url", "date", "datetime-local", "month", "week", "time",
  "search", "checkbox", "radio", "file", "hidden", "color", "range", "submit", "button", "reset", "image",
]);

const SKIP_INPUTMODES = new Set(["email", "numeric", "decimal", "tel", "url", "search"]);

const SKIP_AUTOCOMPLETE = /(username|email|one-time-code|url|password)/i;

const SKIP_HINT = /(e-?mail|@|https?:|www\.|drive|link|url|user ?name|password|\bcode\b|otp|search|token)/i;

const LOOKS_LIKE_LINK_OR_EMAIL = /^\s*(https?:|www\.)|@/i;

const inputSetter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")?.set;
const textareaSetter = Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, "value")?.set;

function shouldUppercase(el: HTMLInputElement | HTMLTextAreaElement): boolean {
  if (el.readOnly || el.disabled) return false;
  if (el.closest("[data-keep-case]")) return false;

  if (el instanceof HTMLInputElement && SKIP_TYPES.has((el.getAttribute("type") || "text").toLowerCase())) return false;
  if (SKIP_INPUTMODES.has((el.getAttribute("inputmode") || "").toLowerCase())) return false;
  if (SKIP_AUTOCOMPLETE.test(el.getAttribute("autocomplete") || "")) return false;

  const hints = [
    el.getAttribute("placeholder"),
    el.getAttribute("name"),
    el.id,
    el.getAttribute("aria-label"),
  ].filter(Boolean).join(" ");
  if (SKIP_HINT.test(hints)) return false;

  if (LOOKS_LIKE_LINK_OR_EMAIL.test(el.value)) return false;

  return true;
}

function onInput(e: Event): void {
  const el = e.target;
  if (!(el instanceof HTMLInputElement || el instanceof HTMLTextAreaElement)) return;
  if ((e as InputEvent).isComposing) return;          // let IME / phone keyboards finish the word first
  if (!shouldUppercase(el)) return;

  const value = el.value;
  const upper = value.toUpperCase();
  if (upper === value) return;

  const start = el.selectionStart;
  const end = el.selectionEnd;

  // The native setter bypasses React's value tracker, so React still treats this as a change.
  const setter = el instanceof HTMLInputElement ? inputSetter : textareaSetter;
  if (setter) setter.call(el, upper); else el.value = upper;

  // Uppercasing almost never changes the length; keep the cursor in place when it doesn't.
  if (start !== null && end !== null && upper.length === value.length) {
    try { el.setSelectionRange(start, end); } catch { /* some input types don't support selection */ }
  }
}

let installed = false;

/** Call once at startup. */
export function installAutoUppercase(): void {
  if (installed || typeof document === "undefined") return;
  installed = true;
  document.addEventListener("input", onInput, true);
  // After an IME / predictive keyboard finishes a word, send one more "input" so the listener
  // above uppercases it and React receives the new value.
  document.addEventListener("compositionend", e => {
    const el = e.target;
    if ((el instanceof HTMLInputElement || el instanceof HTMLTextAreaElement) && shouldUppercase(el)
        && el.value !== el.value.toUpperCase()) {
      el.dispatchEvent(new Event("input", { bubbles: true }));
    }
  }, true);
}
