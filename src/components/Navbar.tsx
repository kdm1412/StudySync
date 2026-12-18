import { Link } from "react-router-dom";
import { Button } from "@/components/ui/button";
import { BookOpen, Menu, LogOut, Shield } from "lucide-react";
import { Sheet, SheetClose, SheetContent, SheetHeader, SheetTitle, SheetTrigger } from "./ui/sheet";
import { useAuth } from "@/contexts/AuthContext";
import { ThemeToggle } from "./ThemeToggle";

const Navbar = () => {
  const { user, role, signOut } = useAuth();

  return (
    <nav className="sticky top-0 z-50 border-b bg-background/95 backdrop-blur supports-[backdrop-filter]:bg-background/60">
      <div className="container mx-auto flex h-16 items-center justify-between px-4">
        <Link to="/" className="flex items-center gap-2">
          <BookOpen className="h-6 w-6 text-primary" />
          <span className="text-xl font-bold text-foreground">StudySync</span>
        </Link>

        <div className="hidden items-center gap-4 md:flex">
          <Link
            to="/courses"
            className="text-sm font-medium text-muted-foreground transition-colors hover:text-foreground"
          >
            Courses
          </Link>

          <ThemeToggle />

          {user ? (
            <div className="flex items-center gap-3">
              {role === "admin" && (
                <Link to="/admin">
                  <Button variant="ghost" size="sm">
                    <Shield className="mr-1 h-4 w-4" />
                    Admin
                  </Button>
                </Link>
              )}
              <Link to="/dashboard">
                <Button variant="ghost" size="sm">
                  <BookOpen className="mr-1 h-4 w-4" />
                  My Courses
                </Button>
              </Link>
              <Button aria-label="Sign out" variant="ghost" size="icon" className="text-muted-foreground" onClick={signOut}>
                <LogOut className="h-4 w-4" />
              </Button>
            </div>
          ) : (
            <Link to="/auth/login">
              <Button size="sm">Sign In</Button>
            </Link>
          )}
        </div>
        <div className="flex items-center gap-2 md:hidden">
          <ThemeToggle />
          <Sheet>
            <SheetTrigger asChild><Button variant="ghost" size="icon" aria-label="Open navigation"><Menu className="h-5 w-5" /></Button></SheetTrigger>
            <SheetContent className="w-[85vw] max-w-sm">
              <SheetHeader><SheetTitle>StudySync</SheetTitle></SheetHeader>
              <div className="mt-6 flex flex-col gap-2">
                <SheetClose asChild><Link className="rounded-md px-3 py-3 hover:bg-muted" to="/courses">Courses</Link></SheetClose>
                {user ? <>
                  <SheetClose asChild><Link className="rounded-md px-3 py-3 hover:bg-muted" to="/dashboard">My Courses</Link></SheetClose>
                  {role === "admin" && <SheetClose asChild><Link className="rounded-md px-3 py-3 hover:bg-muted" to="/admin">Admin</Link></SheetClose>}
                  <SheetClose asChild><Button className="justify-start" variant="ghost" onClick={signOut}><LogOut className="mr-2 h-4 w-4" />Sign out</Button></SheetClose>
                </> : <SheetClose asChild><Button asChild><Link to="/auth/login">Sign In</Link></Button></SheetClose>}
              </div>
            </SheetContent>
          </Sheet>
        </div>
      </div>
    </nav>
  );
};

export default Navbar;
