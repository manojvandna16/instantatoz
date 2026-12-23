import React from 'react';

interface PaymentBadgesProps {
  size?: 'sm' | 'md';
  className?: string;
}

/**
 * Renders full-color, authentic brand badges for UPI, VISA, Mastercard, RuPay,
 * and Net Banking on crisp white cards so they remain readable on both dark
 * footers and light checkout/pricing surfaces.
 */
export function PaymentBadges({ size = 'md', className = '' }: PaymentBadgesProps) {
  const isSm = size === 'sm';
  const cardClass = isSm
    ? 'inline-flex items-center justify-center bg-white rounded-md border border-gray-200 shadow-xs px-2 h-7 shrink-0'
    : 'inline-flex items-center justify-center bg-white rounded-lg border border-gray-200/90 shadow-sm px-2.5 h-9 shrink-0 transition-transform hover:-translate-y-0.5';

  const h = isSm ? 16 : 20;

  return (
    <div
      className={`flex flex-wrap items-center gap-2 ${className}`.trim()}
      aria-label="Accepted payment methods: UPI, VISA, Mastercard, RuPay, Net Banking"
    >
      {/* UPI — NPCI Charcoal Wordmark + Saffron & India Green Chevrons */}
      <span className={cardClass} title="UPI (GPay, PhonePe, Paytm, BHIM)">
        <svg
          viewBox="0 0 84 28"
          width={Math.round((84 * h) / 28)}
          height={h}
          className="block"
          role="img"
          aria-label="UPI"
        >
          <text
            x="4"
            y="21"
            fontFamily="system-ui, -apple-system, 'Segoe UI', sans-serif"
            fontSize="21"
            fontWeight="900"
            fontStyle="italic"
            letterSpacing="-0.8"
            fill="#3C4043"
          >
            UPI
          </text>
          <polygon points="54,4 67,14 50,24" fill="#F37221" />
          <polygon points="62,4 75,14 58,24" fill="#0B8843" />
        </svg>
      </span>

      {/* VISA — Classic Royal Blue Wordmark + Visa Blue & Gold Stripes */}
      <span className={cardClass} title="VISA Credit & Debit Cards">
        <svg
          viewBox="0 0 68 28"
          width={Math.round((68 * h) / 28)}
          height={h}
          className="block"
          role="img"
          aria-label="VISA"
        >
          <rect x="4" y="2" width="60" height="3" rx="1" fill="#1A1F71" />
          <text
            x="34"
            y="19.5"
            textAnchor="middle"
            fontFamily="system-ui, -apple-system, 'Segoe UI', sans-serif"
            fontSize="16"
            fontWeight="900"
            fontStyle="italic"
            letterSpacing="0.5"
            fill="#1A1F71"
          >
            VISA
          </text>
          <rect x="4" y="23" width="60" height="3" rx="1" fill="#F7B600" />
        </svg>
      </span>

      {/* Mastercard — Classic Red, Orange Intersection & Amber Circles + Wordmark */}
      <span className={cardClass} title="Mastercard Credit & Debit Cards">
        <svg
          viewBox="0 0 108 28"
          width={Math.round((108 * h) / 28)}
          height={h}
          className="block"
          role="img"
          aria-label="Mastercard"
        >
          <circle cx="14" cy="14" r="9.5" fill="#EB001B" />
          <circle cx="25" cy="14" r="9.5" fill="#F79E1B" />
          <path
            d="M 19.5 6.254 A 9.5 9.5 0 0 1 19.5 21.746 A 9.5 9.5 0 0 1 19.5 6.254 Z"
            fill="#FF5F00"
          />
          <text
            x="38"
            y="17.5"
            fontFamily="system-ui, -apple-system, 'Segoe UI', sans-serif"
            fontSize="10.5"
            fontWeight="700"
            letterSpacing="-0.2"
            fill="#1F2937"
          >
            mastercard
          </text>
        </svg>
      </span>

      {/* RuPay — Navy Wordmark + Signature Saffron & India Green Arrows */}
      <span className={cardClass} title="RuPay Domestic Cards">
        <svg
          viewBox="0 0 92 28"
          width={Math.round((92 * h) / 28)}
          height={h}
          className="block"
          role="img"
          aria-label="RuPay"
        >
          <text
            x="4"
            y="20"
            fontFamily="system-ui, -apple-system, 'Segoe UI', sans-serif"
            fontSize="17"
            fontWeight="900"
            fontStyle="italic"
            letterSpacing="-0.4"
            fill="#1C3C8C"
          >
            RuPay
          </text>
          <polygon points="67,5 77,14 64,23" fill="#F37021" />
          <polygon points="75,5 85,14 72,23" fill="#098842" />
        </svg>
      </span>

      {/* Net Banking — Royal Blue & Teal Bank Building Icon + Label */}
      <span className={cardClass} title="Net Banking (All Major Indian Banks)">
        <svg
          viewBox="0 0 112 28"
          width={Math.round((112 * h) / 28)}
          height={h}
          className="block"
          role="img"
          aria-label="Net Banking"
        >
          <polygon points="15,4 5,10 25,10" fill="#1D4ED8" />
          <rect x="6" y="10.5" width="18" height="2" rx="0.5" fill="#0F766E" />
          <rect x="8" y="13.2" width="2.5" height="7" fill="#1D4ED8" />
          <rect x="13.75" y="13.2" width="2.5" height="7" fill="#1D4ED8" />
          <rect x="19.5" y="13.2" width="2.5" height="7" fill="#1D4ED8" />
          <rect x="5" y="21" width="20" height="2" rx="0.5" fill="#0F766E" />
          <rect x="3.5" y="23.5" width="23" height="2" rx="0.5" fill="#1D4ED8" />
          <text
            x="31"
            y="18"
            fontFamily="system-ui, -apple-system, 'Segoe UI', sans-serif"
            fontSize="11.5"
            fontWeight="700"
            letterSpacing="-0.2"
            fill="#0F172A"
          >
            Net Banking
          </text>
        </svg>
      </span>
    </div>
  );
}
