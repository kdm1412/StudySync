import { Link } from "react-router-dom";

export default function SiteFooter() {
  return <footer className="border-t bg-background">
    <div className="container mx-auto flex flex-col gap-3 px-4 py-6 text-sm text-muted-foreground sm:flex-row sm:items-center sm:justify-between">
      <span>© {new Date().getFullYear()} StudySync</span>
      <nav aria-label="Legal" className="flex flex-wrap gap-x-5 gap-y-2">
        <Link className="hover:text-foreground" to="/privacy-policy">Privacy Policy</Link>
        <Link className="hover:text-foreground" to="/terms-of-service">Terms of Service</Link>
      </nav>
    </div>
  </footer>;
}
