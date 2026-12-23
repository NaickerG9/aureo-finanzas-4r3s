import type { Card, Profile } from '../lib/types';
import { cx } from '../lib/utils';

interface CardFaceProps {
  card: Card;
  profile?: Profile;
  size?: 'sm' | 'md' | 'lg';
  className?: string;
  onClick?: () => void;
  selected?: boolean;
}

/** Representación visual de una tarjeta (solo últimos 4 dígitos; nunca CVV ni número completo). */
export function CardFace({ card, profile, size = 'md', className, onClick, selected }: CardFaceProps) {
  const Comp = onClick ? 'button' : 'div';
  return (
    <Comp
      type={onClick ? 'button' : undefined}
      className={cx('bank-card', `bank-card--${size}`, selected && 'is-selected', className)}
      data-theme={card.theme}
      onClick={onClick}
      aria-label={`${card.name}, ${card.network} terminada en ${card.last4}`}
    >
      <span className="bank-card__sheen" aria-hidden="true" />
      <span className="bank-card__ring bank-card__ring--a" aria-hidden="true" />
      <span className="bank-card__ring bank-card__ring--b" aria-hidden="true" />
      <div className="bank-card__top">
        <span className="bank-card__brand">
          <span className="bank-card__brand-mark" aria-hidden="true">
            {card.issuer.slice(0, 1).toUpperCase()}
          </span>
          <span className="bank-card__issuer">{card.issuer}</span>
        </span>
        <span className="bank-card__kind">
          {card.cardType === 'credit' ? 'Crédito' : card.cardType === 'debit' ? 'Débito' : card.cardType === 'virtual' ? 'Virtual' : 'Prepago'}
        </span>
      </div>
      <div className="bank-card__mid">
        <svg className="bank-card__chip" viewBox="0 0 38 28" aria-hidden="true">
          <rect x="0.75" y="0.75" width="36.5" height="26.5" rx="5.5" />
          <path d="M0.75 10.5h11M0.75 17.5h11M26.25 10.5h11M26.25 17.5h11M11.75 0.75v26.5M26.25 0.75v26.5M11.75 14h14.5" />
        </svg>
        <svg className="bank-card__wave" viewBox="0 0 22 22" aria-hidden="true">
          <path d="M6 11c0-3.2 1.4-5.6 3.8-7.2M9.5 12.6c0-3 1.3-5.2 3.5-6.7M13 14.3c0-2.8 1.1-4.8 3.2-6.2" />
        </svg>
      </div>
      <div className="bank-card__number">
        <span className="bank-card__dots">••••</span>
        <span className="bank-card__dots">••••</span>
        <span className="bank-card__dots">••••</span>
        <span className="bank-card__last4">{card.last4}</span>
      </div>
      <div className="bank-card__bottom">
        <div className="bank-card__holder">
          <span className="bank-card__micro">TITULAR</span>
          <span className="bank-card__name">{profile?.name ?? card.name}</span>
        </div>
        <span className="bank-card__network" data-network={card.network}>
          {card.network === 'Mastercard' ? (
            <>
              <i className="mc-dot mc-dot--a" />
              <i className="mc-dot mc-dot--b" />
            </>
          ) : card.network === 'Amex' ? (
            'AMEX'
          ) : card.network === 'Visa' ? (
            'VISA'
          ) : (
            card.network.toUpperCase()
          )}
        </span>
      </div>
    </Comp>
  );
}
