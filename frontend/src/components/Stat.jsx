import { Link } from 'react-router-dom';

function ArrowUpRight() {
  return (
    <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M7 17 17 7M7 7h10v10" />
    </svg>
  );
}

export default function Stat({ label, value, hint, icon, hero = false, to = null, actionLabel = '' }) {
  return (
    <div className={`stat${hero ? ' stat--hero' : ''}`}>
      <div className="stat__head">
        <div className="stat__label">
          {icon}
          <span>{label}</span>
        </div>
        {to && (
          <Link to={to} className="stat__action" aria-label={actionLabel || label}>
            <ArrowUpRight />
          </Link>
        )}
      </div>
      <div className="stat__value num">{value}</div>
      {hint && <div className="stat__hint">{hint}</div>}
    </div>
  );
}
