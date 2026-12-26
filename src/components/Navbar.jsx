import { useState, useRef, useEffect } from "react";
import {
  Home,
  Gamepad2,
  Radio,
  Trophy,
  Users,
  Search,
  X,
  Menu,
  User,
  LogOut,
  Info,
} from "lucide-react";
import gamezLogo from "./assets/gamez-logo.png";
import "./Navbar.css";

export default function Navbar({
  user,
  searchQuery,
  onSearchChange,
  onNavigate,
  onLogout,
  activePage,
  inviteCount = 0,
}) {
  const [profileOpen, setProfileOpen] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const menuRef = useRef(null);

  const userName = user?.name || "Player";
  const userEmail = user?.email || "";
  const userPhoto = user?.photo || "";
  const avatarLetter = (userName || userEmail || "P")[0].toUpperCase();

  useEffect(() => {
    const handleClickOutside = (e) => {
      if (menuRef.current && !menuRef.current.contains(e.target)) {
        setProfileOpen(false);
      }
    };
    const handleKeyDown = (e) => {
      if (e.key === "Escape") {
        setProfileOpen(false);
        setMenuOpen(false);
        setSearchOpen(false);
      }
    };
    document.addEventListener("mousedown", handleClickOutside);
    document.addEventListener("keydown", handleKeyDown);
    return () => {
      document.removeEventListener("mousedown", handleClickOutside);
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, []);

  const navigateAndClose = (target) => {
    setProfileOpen(false);
    setMenuOpen(false);
    onNavigate(target);
  };

  const navItems = [
    { id: "home", label: "Home", icon: Home },
    { id: "games", label: "Games", icon: Gamepad2 },
    { id: "friends", label: "Friends", icon: Users, badge: inviteCount },
    { id: "rankings", label: "Rankings", icon: Trophy },
    { id: "live", label: "Live", icon: Radio },
  ];

  return (
    <>
      <header className="navbar">
        {/* Left: Brand Logo */}
        <button
          type="button"
          className="nav-brand"
          onClick={() => navigateAndClose("home")}
        >
          <img src={gamezLogo} alt="GAMEZ" className="brand-logo-img" />
          <span className="brand-text">GAMEZ</span>
        </button>

        {/* Center: Desktop Nav Links */}
        <nav className="nav-links" aria-label="Main navigation">
          {navItems.map((item) => {
            const Icon = item.icon;
            const isActive =
              activePage === item.id ||
              (item.id === "games" && activePage === "home");
            return (
              <button
                key={item.id}
                type="button"
                className={`nav-link ${isActive ? "active" : ""}`}
                onClick={() =>
                  navigateAndClose(item.id === "games" ? "home" : item.id)
                }
              >
                <Icon size={16} strokeWidth={2.2} />
                <span>{item.label}</span>
                {item.badge > 0 && (
                  <span className="nav-badge">{item.badge}</span>
                )}
              </button>
            );
          })}
        </nav>

        {/* Right: Search + Profile + Mobile Hamburger */}
        <div className="nav-right">
          <div className={`nav-search ${searchOpen ? "open" : ""}`}>
            <Search size={16} className="search-icon" />
            <input
              type="text"
              placeholder="Search games..."
              value={searchQuery}
              onChange={(e) => {
                onSearchChange(e.target.value);
                if (activePage !== "home") onNavigate("home");
              }}
            />
            {searchQuery && (
              <button
                type="button"
                className="clear-btn"
                onClick={() => onSearchChange("")}
                aria-label="Clear search"
              >
                <X size={14} />
              </button>
            )}
          </div>

          <button
            type="button"
            className="icon-btn mobile-search-toggle"
            aria-label="Toggle search"
            onClick={() => setSearchOpen((prev) => !prev)}
          >
            <Search size={19} />
          </button>

          {/* Profile / Login Button */}
          <div className="nav-profile" ref={menuRef}>
            <button
              type="button"
              className="profile-trigger"
              aria-expanded={profileOpen}
              onClick={() => setProfileOpen((prev) => !prev)}
            >
              {userPhoto ? (
                <img
                  src={userPhoto}
                  alt="Profile"
                  referrerPolicy="no-referrer"
                />
              ) : (
                <span className="avatar">{avatarLetter}</span>
              )}
              <span className="profile-name">{userName}</span>
            </button>

            {profileOpen && (
              <div className="profile-dropdown">
                <div className="dropdown-header">
                  <b>{userName}</b>
                  <small>{userEmail}</small>
                </div>
                <hr />
                <button
                  type="button"
                  onClick={() => navigateAndClose("profile")}
                >
                  <User size={16} />
                  <span>View Profile</span>
                </button>
                <button
                  type="button"
                  onClick={() => navigateAndClose("friends")}
                >
                  <Users size={16} />
                  <span>Friends List</span>
                  {inviteCount > 0 && (
                    <span className="nav-badge inline">{inviteCount}</span>
                  )}
                </button>
                <hr />
                <button
                  type="button"
                  className="logout-btn"
                  onClick={() => {
                    setProfileOpen(false);
                    setMenuOpen(false);
                    onLogout();
                  }}
                >
                  <LogOut size={16} />
                  <span>Log out</span>
                </button>
              </div>
            )}
          </div>

          {/* Mobile Hamburger */}
          <button
            type="button"
            className="nav-burger"
            aria-label="Open menu"
            aria-expanded={menuOpen}
            onClick={() => setMenuOpen((prev) => !prev)}
          >
            {menuOpen ? <X size={22} /> : <Menu size={22} />}
          </button>
        </div>
      </header>

      {/* Mobile Drawer */}
      {menuOpen && (
        <div
          className="nav-drawer-backdrop"
          onClick={() => setMenuOpen(false)}
        >
          <nav
            className="nav-drawer"
            aria-label="Mobile navigation"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="drawer-user">
              {userPhoto ? (
                <img
                  src={userPhoto}
                  alt="Profile"
                  referrerPolicy="no-referrer"
                />
              ) : (
                <span className="avatar">{avatarLetter}</span>
              )}
              <div>
                <b>{userName}</b>
                <small>{userEmail}</small>
              </div>
            </div>

            <button
              type="button"
              className={activePage === "home" ? "active" : ""}
              onClick={() => navigateAndClose("home")}
            >
              <Home size={18} />
              <span>Home</span>
            </button>

            <button
              type="button"
              className={activePage === "friends" ? "active" : ""}
              onClick={() => navigateAndClose("friends")}
            >
              <Users size={18} />
              <span>Friends</span>
              {inviteCount > 0 && (
                <span className="nav-badge inline">{inviteCount}</span>
              )}
            </button>

            <button
              type="button"
              className={activePage === "profile" ? "active" : ""}
              onClick={() => navigateAndClose("profile")}
            >
              <User size={18} />
              <span>Profile</span>
            </button>

            <button
              type="button"
              onClick={() => navigateAndClose("about")}
            >
              <Info size={18} />
              <span>About</span>
            </button>

            <hr />

            <button
              type="button"
              className="logout-btn"
              onClick={() => {
                setMenuOpen(false);
                onLogout();
              }}
            >
              <LogOut size={18} />
              <span>Log out</span>
            </button>
          </nav>
        </div>
      )}

      {/* Mobile Bottom Navigation Bar */}
      <nav className="mobile-bottom-nav" aria-label="Bottom navigation">
        <button
          type="button"
          className={activePage === "home" ? "active" : ""}
          onClick={() => navigateAndClose("home")}
        >
          <Home size={20} />
          <span>Home</span>
        </button>

        <button
          type="button"
          onClick={() => {
            navigateAndClose("home");
            setTimeout(() => {
              document
                .getElementById("popular-games")
                ?.scrollIntoView({ behavior: "smooth" });
            }, 50);
          }}
        >
          <Gamepad2 size={20} />
          <span>Games</span>
        </button>

        <button
          type="button"
          className="bottom-center-logo"
          aria-label="GAMEZ Home"
          onClick={() => navigateAndClose("home")}
        >
          <img src={gamezLogo} alt="GAMEZ" />
        </button>

        <button
          type="button"
          className={activePage === "friends" ? "active" : ""}
          onClick={() => navigateAndClose("friends")}
        >
          <Users size={20} />
          <span>Friends</span>
          {inviteCount > 0 && <span className="dot-badge" />}
        </button>

        <button
          type="button"
          className={activePage === "profile" ? "active" : ""}
          onClick={() => navigateAndClose("profile")}
        >
          <User size={20} />
          <span>Profile</span>
        </button>
      </nav>
    </>
  );
}