const GUEST_MODE_KEY = "tadka:guest-mode";

export function isGuestMode() {
  return typeof window !== "undefined" && window.localStorage.getItem(GUEST_MODE_KEY) === "active";
}

export function startGuestMode() {
  window.localStorage.setItem(GUEST_MODE_KEY, "active");
  window.localStorage.removeItem("tadka:guest-preview-data:v1");
}

export function endGuestMode() {
  if (typeof window !== "undefined") window.localStorage.removeItem(GUEST_MODE_KEY);
}
