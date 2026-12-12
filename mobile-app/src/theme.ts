export const theme = {
  colors: {
    bg: "#F4F0E6",
    ink: "#1A2332",
    muted: "#5C6B73",
    line: "#E2D9CC",
    card: "#FFFDF8",
    teal: "#0E7C66",
    tealDark: "#0A5C4C",
    tealSoft: "#E5F4EF",
    terracotta: "#C4654A",
    gold: "#C5922C",
    goldSoft: "#FFF4E4",
    danger: "#A33B3B",
    white: "#FFFFFF",
    boxes: ["#C4654A", "#D4843A", "#C5922C", "#3D8B74", "#0E7C66", "#1D4E89", "#5C4D7A"],
  },
  fonts: {
    persian: "Vazirmatn_400Regular",
    persianMedium: "Vazirmatn_500Medium",
    persianBold: "Vazirmatn_700Bold",
    english: "Literata_500Medium",
    englishBold: "Literata_700Bold",
  },
};

export function faNumber(value: number): string {
  return new Intl.NumberFormat("fa-IR").format(value);
}

export function localDateKey(date = new Date()): string {
  return new Intl.DateTimeFormat("en-CA", {
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(date);
}

export function formatDay(date: string): string {
  const parsed = new Date(`${date}T12:00:00`);
  return new Intl.DateTimeFormat("fa-IR", { year: "numeric", month: "short", day: "numeric" }).format(parsed);
}
