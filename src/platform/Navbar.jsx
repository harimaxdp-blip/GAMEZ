import { useState, useRef, useEffect } from "react";
import {
  Gamepad2,
  Home as House,
  Users,
  Swords,
  CircleUser,
  LogOut,
  Search,
  X,
  Menu,
  User,
} from "lucide-react";
import gamezLogo from "./gamez-logo.png";

export default function GamezNavbar({
  user,
  page,
  homeView = "welcome",
  social,
  room,
  invites = [],
  searchQuery = "",
  onSearchChange,
  onGoHome,
  onGoGames,
  onGo,
  onOpenSocial,
  onLogout,
}) {
  const [menuOpen, setMenuOpen] = useState(false);
  const [profileOpen, setProfileOpen] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const profileRef = useRef(null);

  const userName = user?.name || "Player";
  const userEmail = user?.email || "";
  const userPhoto = user?.photo || "";
  const avatarLetter = (userName || userEmail || "P")[0].toUpperCase();

  useEffect(() => {
    const onDown = (e) => {
      if (profileRef.current && !profileRef.current.contains(e.target)) {
        setProfileOpen(false);
      }
    };
    const onKey = (e) => {
      if (e.key === "Escape") {
        setProfileOpen(false);
        setMenuOpen(false);
        setSearchOpen(false);
      }
    };
    document.addEventListener("mousedown", onDown);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onDown);
      document.removeEventListener("keydown", onKey);
    };
  }, []);

  const isHomeActive = !social && page === "home" && homeView === "welcome";
  const isGamesActive =
    !social && ((page === "home" && homeView === "games") || page === "mode");

  return (
    <>
      <header className="gz-nav">
        <button
          type="button"
          className="gz-brand"
          onClick={() => {
            setMenuOpen(false);
            onGoHome();
          }}
        >
          <img draggable={false} src={gamezLogo} alt="GAMEZ" className="gz-brand-img" />
          <span className="gz-brand-text">GAMEZ</span>
        </button>

        <nav className="gz-links" aria-label="Primary">
          <button
            type="button"
            className={isHomeActive ? "on" : ""}
            onClick={() => {
              setMenuOpen(false);
              onGoHome();
            }}
          >
            <House size={16} />
            <span>Home</span>
          </button>

          <button
            type="button"
            className={isGamesActive ? "on" : ""}
            onClick={() => {
              setMenuOpen(false);
              onGoGames();
            }}
          >
            <Gamepad2 size={16} />
            <span>Games</span>
          </button>

          <button
            type="button"
            className={social ? "on" : ""}
            onClick={() => {
              setMenuOpen(false);
              onOpenSocial("friends");
            }}
          >
            <Users size={16} />
            <span>Friends</span>
            {invites.length > 0 && <i className="gz-badge">{invites.length}</i>}
          </button>

          {room && (
            <button
              type="button"
              className={!social && page === "match" ? "on" : ""}
              onClick={() => {
                setMenuOpen(false);
                onGo("match");
              }}
            >
              <Swords size={16} />
              <span>Lobby</span>
            </button>
          )}

          <button
            type="button"
            className={!social && page === "profile" ? "on" : ""}
            onClick={() => {
              setMenuOpen(false);
              onGo("profile");
            }}
          >
            <CircleUser size={16} />
            <span>Profile</span>
          </button>
        </nav>

        <div className="gz-right">
          <div className={`gz-search ${searchOpen ? "open" : ""}`}>
            <Search size={15} />
            <input
              type="text"
              placeholder="Search games..."
              value={searchQuery}
              onChange={(e) => {
                const val = e.target.value;
                onSearchChange(val);
                if (val.trim()) onGoGames(false);
              }}
            />
            {searchQuery && (
              <button
                type="button"
                className="gz-clear"
                aria-label="Clear search"
                onClick={() => onSearchChange("")}
              >
                <X size={13} />
              </button>
            )}
          </div>

          <button
            type="button"
            className="gz-icon-btn gz-search-toggle"
            aria-label="Toggle search"
            onClick={() => setSearchOpen((v) => !v)}
          >
            <Search size={18} />
          </button>

          <div className="gz-profile" ref={profileRef}>
            <button
              type="button"
              className="gz-login-pill"
              aria-expanded={profileOpen}
              onClick={() => setProfileOpen((v) => !v)}
            >
              {userPhoto ? (
                <img draggable={false} src={userPhoto} alt="" referrerPolicy="no-referrer" />
              ) : (
                <span className="gz-avatar">{avatarLetter}</span>
              )}
              <span>{userName}</span>
            </button>

            {profileOpen && (
              <div className="gz-dropdown">
                <div className="gz-drop-head">
                  <b>{userName}</b>
                  <small>{userEmail}</small>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setProfileOpen(false);
                    onGo("profile");
                  }}
                >
                  <User size={15} /> Profile
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setProfileOpen(false);
                    onOpenSocial("friends");
                  }}
                >
                  <Users size={15} /> Friends
                  {invites.length > 0 && (
                    <i className="gz-badge inline">{invites.length}</i>
                  )}
                </button>
                <hr />
                <button
                  type="button"
                  className="danger"
                  onClick={() => {
                    setProfileOpen(false);
                    onLogout();
                  }}
                >
                  <LogOut size={15} /> Log out
                </button>
              </div>
            )}
          </div>

          <button
            type="button"
            className="gz-icon-btn gz-burger"
            aria-label="Toggle menu"
            aria-expanded={menuOpen}
            onClick={() => setMenuOpen((v) => !v)}
          >
            {menuOpen ? <X size={20} /> : <Menu size={20} />}
          </button>
        </div>
      </header>

      {menuOpen && (
        <div className="gz-drawer-bg" onClick={() => setMenuOpen(false)}>
          <aside className="gz-drawer" onClick={(e) => e.stopPropagation()}>
            <div className="gz-drawer-user">
              {userPhoto ? (
                <img draggable={false} src={userPhoto} alt="" referrerPolicy="no-referrer" />
              ) : (
                <span className="gz-avatar">{avatarLetter}</span>
              )}
              <div>
                <b>{userName}</b>
                <small>{userEmail}</small>
              </div>
            </div>

            <button
              type="button"
              onClick={() => {
                setMenuOpen(false);
                onGoHome();
              }}
            >
              <House size={17} /> Home
            </button>
            <button
              type="button"
              onClick={() => {
                setMenuOpen(false);
                onGoGames();
              }}
            >
              <Gamepad2 size={17} /> Games
            </button>
            <button
              type="button"
              onClick={() => {
                setMenuOpen(false);
                onOpenSocial("friends");
              }}
            >
              <Users size={17} /> Friends
              {invites.length > 0 && (
                <i className="gz-badge inline">{invites.length}</i>
              )}
            </button>
            <button
              type="button"
              onClick={() => {
                setMenuOpen(false);
                onGo("profile");
              }}
            >
              <CircleUser size={17} /> Profile
            </button>
            <hr />
            <button
              type="button"
              className="danger"
              onClick={() => {
                setMenuOpen(false);
                onLogout();
              }}
            >
              <LogOut size={17} /> Log out
            </button>
          </aside>
        </div>
      )}

      <nav className="gz-bottom-nav" aria-label="Mobile navigation">
        <button
          type="button"
          className={isHomeActive ? "on" : ""}
          onClick={onGoHome}
        >
          <House size={19} />
          <span>Home</span>
        </button>
        <button
          type="button"
          className={isGamesActive ? "on" : ""}
          onClick={onGoGames}
        >
          <Gamepad2 size={19} />
          <span>Games</span>
        </button>
        <button
          type="button"
          className="gz-bottom-center"
          aria-label="GAMEZ"
          onClick={onGoHome}
        >
          <img draggable={false} src={gamezLogo} alt="GAMEZ" />
        </button>
        <button
          type="button"
          className={social ? "on" : ""}
          onClick={() => onOpenSocial("friends")}
        >
          <Users size={19} />
          <span>Friends</span>
          {invites.length > 0 && <i className="gz-dot" />}
        </button>
        <button
          type="button"
          className={!social && page === "profile" ? "on" : ""}
          onClick={() => onGo("profile")}
        >
          <CircleUser size={19} />
          <span>Profile</span>
        </button>
      </nav>
    </>
  );
}