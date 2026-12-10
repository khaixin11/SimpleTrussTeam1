import { NavLink } from "react-router-dom";

export function Navbar() {
  return (
    <header className="navbar">
      <div className="navbar-inner">
        <NavLink to="/" className="brand">
          <span className="brand-mark">AI</span>
          <span>AI Service Desk</span>
        </NavLink>
        <nav className="nav-links" aria-label="Main navigation">
          <NavLink
            to="/"
            end
            className={({ isActive }) =>
              `nav-link${isActive ? " active" : ""}`
            }
          >
            Tickets
          </NavLink>
          <NavLink
            to="/create"
            className={({ isActive }) =>
              `nav-link${isActive ? " active" : ""}`
            }
          >
            + Create Ticket
          </NavLink>
        </nav>
      </div>
    </header>
  );
}
