import "./style.css";
export const viewport = { themeColor: "#141323", colorScheme: "dark" };
export const metadata = {
  title: { default: "Dungeon Party", template: "%s · Dungeon Party" },
  description: "A tabletop adventure for remote teams.",
};
export default function Layout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
