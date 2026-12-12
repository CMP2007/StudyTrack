function Card({ title, description, action, children, className = '' }) {
  return (
    <section className={`card ${className}`.trim()}>
      {title && (
        <header className={`card__header${action ? ' card__header--with-action' : ''}`}>
          <div className="card__heading">
            <h3 className="card__title">{title}</h3>
            {description && <p className="card__description">{description}</p>}
          </div>
          {action && <div className="card__action">{action}</div>}
        </header>
      )}
      <div className="card__body">{children}</div>
    </section>
  );
}

export default Card;
