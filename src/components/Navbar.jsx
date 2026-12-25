import { useState, useRef, useEffect } from "react";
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
  const menuRef = useRef(null);

  const userName = user?.name || "Player";
  const userEmail = user?.email || "";
  const userPhoto = user?.photo || "";
  const avatarLetter = (userName || userEmail || "P")[0].toUpperCase();

  // Close dropdown & mobile drawer on outside click / Escape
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

  return (
    <>
      <header className="navbar">
        {/* Mobile Hamburger */}
        <button
          type="button"
          className="nav-burger"
          aria-label="Open menu"
          aria-expanded={menuOpen}
          onClick={() => setMenuOpen((prev) => !prev)}
        >
          {menuOpen ? "✕" : "☰"}
        </button>

        {/* Left: Brand / Home */}
        <button
          type="button"
          className="nav-brand"
          onClick={() => navigateAndClose("home")}
        >
          <span className="brand-emoji" aria-hidden="true">🎮</span>
          <span className="brand-text">Party Games</span>
        </button>

        {/* Center: Search */}
        <div className="nav-search">
          <span className="search-icon" aria-hidden="true">🔍</span>
          <input
            type="text"
            placeholder="Search games or friends..."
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
              ✕
            </button>
          )}
        </div>

        {/* Right: Desktop Friends & Profile */}
        <div className="nav-actions">
          <button
            type="button"
            className={`nav-btn ${activePage === "friends" ? "active" : ""}`}
            onClick={() => navigateAndClose("friends")}
          >
            <span aria-hidden="true">👥</span>
            <span>Friends</span>
            {inviteCount > 0 && (
              <span className="nav-badge">{inviteCount}</span>
            )}
          </button>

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
                  👤 View Profile
                </button>
                <button
                  type="button"
                  onClick={() => navigateAndClose("friends")}
                >
                  👥 Friends List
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
                  🚪 Log out
                </button>
              </div>
            )}
          </div>
        </div>
      </header>

      {/* Mobile Hamburger Drawer */}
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
              🏠 Games Home
            </button>

            <button
              type="button"
              className={activePage === "friends" ? "active" : ""}
              onClick={() => navigateAndClose("friends")}
            >
              <span>👥 Friends</span>
              {inviteCount > 0 && (
                <span className="nav-badge">{inviteCount}</span>
              )}
            </button>

            <button
              type="button"
              className={activePage === "profile" ? "active" : ""}
              onClick={() => navigateAndClose("profile")}
            >
              👤 Profile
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
              🚪 Log out
            </button>
          </nav>
        </div>
      )}
    </>
  );
}