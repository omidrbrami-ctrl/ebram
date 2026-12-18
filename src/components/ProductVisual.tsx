import { useEffect, useId, useState } from 'react';

interface ProductVisualProps {
  imageUrl?: string;
  plateKey?: string;
  alt: string;
  className?: string;
  aspectClass?: string;
  mode?: 'photo' | 'plate';
  angleDeg?: number;
  accentHex?: string;
  priority?: boolean;
}

export function toWebpUrl(url?: string): string | null {
  if (!url) return null;
  if (url.startsWith('/src/assets/images/') && url.endsWith('.jpg')) {
    return `${url.slice(0, -4)}.webp`;
  }
  return null;
}

function AtelierFlatSketch({
  plateKey = 'jersey',
  angleDeg = 0,
  accentHex = '#C8102E',
}: {
  plateKey?: string;
  angleDeg?: number;
  accentHex?: string;
}) {
  const uid = useId().replace(/:/g, '');
  const patternId = `grid-${plateKey}-${uid}`;
  const rad = (angleDeg * Math.PI) / 180;
  const scaleX = Math.max(0.32, Math.abs(Math.cos(rad)));
  const shiftX = Math.sin(rad) * 22;

  return (
    <div className="w-full h-full bg-[#EFEFEE] flex items-center justify-center relative overflow-hidden select-none">
      <svg
        viewBox="0 0 400 300"
        className="w-full h-full"
        role="img"
        aria-label={`Arsenal studio flat sketch: ${plateKey}`}
      >
        <defs>
          <pattern id={patternId} width="24" height="24" patternUnits="userSpaceOnUse">
            <path d="M 24 0 L 0 0 0 24" fill="none" stroke="#E2E2DE" strokeWidth="0.7" />
          </pattern>
        </defs>
        <rect width="400" height="300" fill="#EFEFEE" />
        <rect width="400" height="300" fill={`url(#${patternId})`} />

        {/* Baseline & center axis */}
        <line x1="56" y1="246" x2="344" y2="246" stroke="#BEBDB8" strokeWidth="1" />
        <line x1="200" y1="36" x2="200" y2="256" stroke="#D2D2CD" strokeWidth="0.8" strokeDasharray="4 4" />

        <g transform={`translate(${200 + shiftX}, 0) scale(${scaleX}, 1) translate(-200, 0)`}>
          {(plateKey === 'jersey' || plateKey === 'away_kit' || plateKey === 'third_jersey') && (
            <>
              {/* Raglan sleeves */}
              <polygon
                points="154,68 96,112 118,144 148,124"
                fill={plateKey === 'away_kit' ? '#181A1F' : plateKey === 'third_jersey' ? '#EFECE3' : '#FFFFFF'}
                stroke="#111214"
                strokeWidth="1.4"
                strokeLinejoin="round"
              />
              <polygon
                points="246,68 304,112 282,144 252,124"
                fill={plateKey === 'away_kit' ? '#181A1F' : plateKey === 'third_jersey' ? '#EFECE3' : '#FFFFFF'}
                stroke="#111214"
                strokeWidth="1.4"
                strokeLinejoin="round"
              />
              {/* Torso */}
              <path
                d="M 154 68 L 148 124 L 144 236 L 256 236 L 252 124 L 246 68 Q 200 94 154 68 Z"
                fill={plateKey === 'away_kit' ? '#181A1F' : plateKey === 'third_jersey' ? '#EFECE3' : accentHex}
                stroke="#111214"
                strokeWidth="1.5"
                strokeLinejoin="round"
              />
              {/* Ribbed crew collar */}
              <path
                d="M 164 68 Q 200 96 236 68 Q 200 84 164 68 Z"
                fill={plateKey === 'away_kit' ? '#8C723C' : plateKey === 'third_jersey' ? '#174938' : '#FFFFFF'}
                stroke="#111214"
                strokeWidth="1.2"
              />
              {/* Minimalist cuff & hem lines */}
              <line x1="101" y1="120" x2="122" y2="140" stroke={plateKey === 'away_kit' ? '#8C723C' : plateKey === 'third_jersey' ? '#174938' : '#C8102E'} strokeWidth="2.5" />
              <line x1="299" y1="120" x2="278" y2="140" stroke={plateKey === 'away_kit' ? '#8C723C' : plateKey === 'third_jersey' ? '#174938' : '#C8102E'} strokeWidth="2.5" />
              <line x1="146" y1="226" x2="254" y2="226" stroke={plateKey === 'away_kit' ? '#8C723C' : plateKey === 'third_jersey' ? '#9E1B32' : '#FFFFFF'} strokeWidth="1.2" strokeDasharray="3 3" />
              {/* Subtle vertical weave line */}
              <line x1="176" y1="88" x2="176" y2="224" stroke={plateKey === 'third_jersey' ? '#174938' : '#FFFFFF'} strokeOpacity={plateKey === 'third_jersey' ? '0.16' : '0.18'} strokeWidth="1" />
              <line x1="200" y1="92" x2="200" y2="224" stroke={plateKey === 'third_jersey' ? '#174938' : '#FFFFFF'} strokeOpacity={plateKey === 'third_jersey' ? '0.14' : '0.12'} strokeWidth="1" />
              <line x1="224" y1="88" x2="224" y2="224" stroke={plateKey === 'third_jersey' ? '#174938' : '#FFFFFF'} strokeOpacity={plateKey === 'third_jersey' ? '0.16' : '0.18'} strokeWidth="1" />
            </>
          )}

          {plateKey === 'jacket' && (
            <>
              {/* Sleeves */}
              <polygon points="148,74 88,162 108,176 146,128" fill="#181A1F" stroke="#111214" strokeWidth="1.4" strokeLinejoin="round" />
              <polygon points="252,74 312,162 292,176 254,128" fill="#181A1F" stroke="#111214" strokeWidth="1.4" strokeLinejoin="round" />
              {/* Crimson shoulder piping */}
              <line x1="144" y1="80" x2="96" y2="154" stroke="#C8102E" strokeWidth="2.4" />
              <line x1="256" y1="80" x2="304" y2="154" stroke="#C8102E" strokeWidth="2.4" />
              {/* Stand collar */}
              <rect x="172" y="54" width="56" height="20" rx="2" fill="#111214" stroke="#111214" strokeWidth="1.3" />
              <line x1="172" y1="60" x2="228" y2="60" stroke="#8C723C" strokeWidth="1.2" />
              {/* Body */}
              <rect x="146" y="74" width="108" height="162" fill="#181A1F" stroke="#111214" strokeWidth="1.5" />
              {/* Center two-way zip */}
              <line x1="200" y1="74" x2="200" y2="236" stroke="#8C9096" strokeWidth="1.4" strokeDasharray="3 2" />
              {/* Side pockets */}
              <line x1="160" y1="174" x2="174" y2="210" stroke="#55585E" strokeWidth="1.4" />
              <line x1="240" y1="174" x2="226" y2="210" stroke="#55585E" strokeWidth="1.4" />
              {/* Rib hem */}
              <rect x="146" y="220" width="108" height="16" fill="#111214" />
            </>
          )}

          {plateKey === 'parka' && (
            <>
              {/* Structured peak hood */}
              <path d="M 160 74 Q 154 36 200 34 Q 246 36 240 74 Z" fill="#141517" stroke="#111214" strokeWidth="1.5" />
              <path d="M 174 74 Q 200 56 226 74" fill="none" stroke="#C8102E" strokeWidth="1.5" />
              {/* Color-blocked sleeves */}
              <polygon points="142,76 80,174 106,188 142,132" fill="#141517" stroke="#111214" strokeWidth="1.4" strokeLinejoin="round" />
              <polygon points="258,76 320,174 294,188 258,132" fill="#141517" stroke="#111214" strokeWidth="1.4" strokeLinejoin="round" />
              {/* Upper crimson chest yoke */}
              <rect x="140" y="74" width="120" height="72" fill={accentHex} stroke="#111214" strokeWidth="1.5" />
              {/* Lower obsidian weather shell */}
              <rect x="140" y="146" width="120" height="94" fill="#16181C" stroke="#111214" strokeWidth="1.5" />
              {/* AquaGuard center storm flap */}
              <rect x="196" y="74" width="8" height="166" fill="#0B0C0E" stroke="#111214" strokeWidth="0.9" />
              {/* Concealed chest zip */}
              <line x1="158" y1="114" x2="184" y2="114" stroke="#FFFFFF" strokeOpacity="0.6" strokeWidth="1.6" />
              {/* Waterproof pocket flaps */}
              <line x1="156" y1="178" x2="180" y2="178" stroke="#C8102E" strokeWidth="2" />
              <line x1="220" y1="178" x2="244" y2="178" stroke="#C8102E" strokeWidth="2" />
              {/* Velcro cuffs */}
              <line x1="84" y1="168" x2="106" y2="181" stroke="#C8102E" strokeWidth="2.4" />
              <line x1="316" y1="168" x2="294" y2="181" stroke="#C8102E" strokeWidth="2.4" />
            </>
          )}

          {plateKey === 'hoodie' && (
            <>
              {/* Double-lined hood */}
              <path d="M 164 78 Q 160 40 200 40 Q 240 40 236 78 Z" fill={accentHex} stroke="#111214" strokeWidth="1.5" />
              {/* Dropped shoulder sleeves */}
              <polygon points="140,80 82,172 108,186 140,136" fill={accentHex} stroke="#111214" strokeWidth="1.4" strokeLinejoin="round" />
              <polygon points="260,80 318,172 292,186 260,136" fill={accentHex} stroke="#111214" strokeWidth="1.4" strokeLinejoin="round" />
              {/* Boxy torso */}
              <rect x="138" y="78" width="124" height="158" rx="3" fill={accentHex} stroke="#111214" strokeWidth="1.5" />
              {/* Kangaroo pocket */}
              <polygon points="160,174 240,174 248,212 152,212" fill="none" stroke="#111214" strokeWidth="1.2" strokeLinejoin="round" />
              {/* Ribbed hem */}
              <line x1="138" y1="220" x2="262" y2="220" stroke="#111214" strokeWidth="1.3" />
              <line x1="158" y1="220" x2="158" y2="236" stroke="#111214" strokeOpacity="0.35" strokeWidth="1" />
              <line x1="178" y1="220" x2="178" y2="236" stroke="#111214" strokeOpacity="0.35" strokeWidth="1" />
              <line x1="200" y1="220" x2="200" y2="236" stroke="#111214" strokeOpacity="0.35" strokeWidth="1" />
              <line x1="222" y1="220" x2="222" y2="236" stroke="#111214" strokeOpacity="0.35" strokeWidth="1" />
              <line x1="242" y1="220" x2="242" y2="236" stroke="#111214" strokeOpacity="0.35" strokeWidth="1" />
            </>
          )}

          {plateKey === 'halfzip' && (
            <>
              {/* High ribbed funnel collar */}
              <rect x="172" y="48" width="56" height="28" rx="2" fill="#2A2D34" stroke="#111214" strokeWidth="1.5" />
              {/* Crimson-gold concealed collar stripe */}
              <line x1="186" y1="54" x2="214" y2="54" stroke="#C8102E" strokeWidth="2" />
              <line x1="186" y1="58" x2="214" y2="58" stroke="#8C723C" strokeWidth="1.2" />
              {/* Fisherman rib sleeves */}
              <polygon points="142,76 84,174 110,188 142,134" fill="#2A2D34" stroke="#111214" strokeWidth="1.4" strokeLinejoin="round" />
              <polygon points="258,76 316,174 290,188 258,134" fill="#2A2D34" stroke="#111214" strokeWidth="1.4" strokeLinejoin="round" />
              {/* Knit body */}
              <rect x="142" y="76" width="116" height="160" rx="2" fill="#2A2D34" stroke="#111214" strokeWidth="1.5" />
              {/* Quarter-zip gunmetal track */}
              <line x1="200" y1="54" x2="200" y2="128" stroke="#B8BCC4" strokeWidth="2" />
              <rect x="196" y="122" width="8" height="10" rx="1" fill="#8C9096" />
              {/* Vertical rib texture lines */}
              {[158, 174, 190, 210, 226, 242].map((x) => (
                <line key={x} x1={x} y1="84" x2={x} y2="218" stroke="#FFFFFF" strokeOpacity="0.11" strokeWidth="1" />
              ))}
              {/* Dense rib hem */}
              <rect x="142" y="218" width="116" height="18" fill="#1D2025" stroke="#111214" strokeWidth="1" />
            </>
          )}

          {plateKey === 'trouser' && (
            <>
              {/* Waistband */}
              <rect x="150" y="54" width="100" height="18" rx="1" fill="#141517" stroke="#111214" strokeWidth="1.4" />
              {/* Crimson internal drawstring knot */}
              <line x1="194" y1="72" x2="188" y2="96" stroke="#C8102E" strokeWidth="1.8" strokeLinecap="round" />
              <line x1="206" y1="72" x2="212" y2="96" stroke="#C8102E" strokeWidth="1.8" strokeLinecap="round" />
              {/* Left & right tapered legs */}
              <polygon points="150,72 200,72 194,122 182,238 156,238 148,140" fill="#1D1F24" stroke="#111214" strokeWidth="1.5" strokeLinejoin="round" />
              <polygon points="200,72 250,72 252,140 244,238 218,238 206,122" fill="#1D1F24" stroke="#111214" strokeWidth="1.5" strokeLinejoin="round" />
              {/* Stitched pintuck creases */}
              <line x1="172" y1="88" x2="169" y2="232" stroke="#55585E" strokeWidth="1" strokeDasharray="3 2" />
              <line x1="228" y1="88" x2="231" y2="232" stroke="#55585E" strokeWidth="1" strokeDasharray="3 2" />
              {/* Side pocket zips */}
              <line x1="154" y1="86" x2="152" y2="122" stroke="#8C723C" strokeWidth="1.4" />
              <line x1="246" y1="86" x2="248" y2="122" stroke="#8C723C" strokeWidth="1.4" />
              {/* Concealed ankle zip ticks */}
              <line x1="156" y1="210" x2="156" y2="236" stroke="#C8102E" strokeWidth="1.6" />
              <line x1="244" y1="210" x2="244" y2="236" stroke="#C8102E" strokeWidth="1.6" />
            </>
          )}

          {plateKey === 'sneaker' && (
            <>
              {/* Upper profile */}
              <path
                d="M 102 204 L 116 146 Q 134 156 156 148 L 194 128 L 246 168 L 296 178 Q 310 184 308 204 Z"
                fill="#FFFFFF"
                stroke="#111214"
                strokeWidth="1.5"
                strokeLinejoin="round"
              />
              {/* Suede toe overlay */}
              <path d="M 244 170 L 296 178 Q 308 184 308 204 L 242 204 Z" fill="#E6E5E0" stroke="#111214" strokeWidth="1.1" />
              {/* Crimson heel tab */}
              <path d="M 106 168 L 122 148 L 136 172 L 104 190 Z" fill="#C8102E" stroke="#111214" strokeWidth="1.1" />
              {/* Midsole */}
              <path d="M 98 204 L 310 204 Q 312 224 294 228 L 108 228 Q 96 226 98 204 Z" fill="#F8F8F6" stroke="#111214" strokeWidth="1.4" />
              {/* Outsole tread */}
              <rect x="104" y="226" width="194" height="8" rx="3" fill="#232528" />
              {/* Laces */}
              <line x1="184" y1="138" x2="196" y2="146" stroke="#111214" strokeWidth="1.4" />
              <line x1="198" y1="146" x2="210" y2="154" stroke="#111214" strokeWidth="1.4" />
              <line x1="212" y1="154" x2="224" y2="162" stroke="#111214" strokeWidth="1.4" />
            </>
          )}

          {plateKey === 'court_shoe' && (
            <>
              {/* Charcoal suede low-profile upper */}
              <path
                d="M 98 206 L 114 156 Q 134 166 160 156 L 194 140 L 250 176 L 302 186 Q 314 192 310 206 Z"
                fill="#2E3137"
                stroke="#111214"
                strokeWidth="1.5"
                strokeLinejoin="round"
              />
              {/* Chalk calfskin quarter stripe */}
              <path d="M 164 158 L 218 156 L 236 206 L 172 206 Z" fill="#F3F1EA" stroke="#111214" strokeWidth="1" />
              {/* Crimson heel tab */}
              <path d="M 102 174 L 118 156 L 130 178 L 100 192 Z" fill="#C8102E" stroke="#111214" strokeWidth="1.1" />
              {/* Caramel gum cupsole */}
              <path d="M 96 206 L 312 206 L 308 232 L 100 232 Z" fill="#A97441" stroke="#111214" strokeWidth="1.4" />
              {/* Sidewall 360 stitch line */}
              <line x1="104" y1="214" x2="304" y2="214" stroke="#F3F1EA" strokeOpacity="0.65" strokeWidth="0.9" strokeDasharray="4 3" />
              {/* Laces */}
              <line x1="184" y1="149" x2="196" y2="156" stroke="#F3F1EA" strokeWidth="1.3" />
              <line x1="198" y1="157" x2="210" y2="164" stroke="#F3F1EA" strokeWidth="1.3" />
              <line x1="212" y1="165" x2="224" y2="172" stroke="#F3F1EA" strokeWidth="1.3" />
            </>
          )}

          {plateKey === 'turf_trainer' && (
            <>
              {/* Low futsal crimson suede silhouette (flat non-marking gum sole, NO cleats) */}
              <path
                d="M 100 208 L 114 162 Q 134 170 158 160 L 194 146 L 254 180 L 304 190 Q 316 196 312 208 Z"
                fill="#8C152B"
                stroke="#111214"
                strokeWidth="1.5"
                strokeLinejoin="round"
              />
              {/* Reinforced double-stitched toe bumper */}
              <path d="M 248 182 L 304 190 Q 314 196 312 208 L 246 208 Z" fill="#6F1022" stroke="#111214" strokeWidth="1.1" />
              {/* Ivory leather side chevron */}
              <polygon points="154,198 188,162 214,168 176,204" fill="#F4F2EC" stroke="#111214" strokeWidth="1" />
              {/* Thin herringbone flat gum sole */}
              <path d="M 98 208 L 314 208 L 310 226 L 102 226 Z" fill="#9A6638" stroke="#111214" strokeWidth="1.3" />
              {[118, 140, 162, 184, 206, 228, 250, 272, 294].map((x) => (
                <line key={x} x1={x} y1="218" x2={x - 5} y2="225" stroke="#111214" strokeOpacity="0.4" strokeWidth="0.9" />
              ))}
            </>
          )}

          {plateKey === 'boot' && (
            <>
              {/* Knit ankle collar */}
              <path d="M 108 142 L 146 130 L 166 154 L 116 170 Z" fill="#141517" stroke="#111214" strokeWidth="1.4" />
              {/* Sleek boot upper */}
              <path
                d="M 104 206 L 116 158 L 164 148 L 236 176 L 300 186 Q 314 192 310 206 Z"
                fill={accentHex}
                stroke="#111214"
                strokeWidth="1.5"
                strokeLinejoin="round"
              />
              {/* Speed soleplate */}
              <path d="M 102 206 L 310 206 L 302 218 L 108 218 Z" fill="#181A1F" stroke="#111214" strokeWidth="1.2" />
              <line x1="112" y1="212" x2="296" y2="212" stroke="#8C723C" strokeWidth="1.5" />
              {/* FG Studs */}
              {[120, 148, 224, 250, 276, 294].map((x) => (
                <polygon key={x} points={`${x - 4},218 ${x + 4},218 ${x + 2},236 ${x - 2},236`} fill="#8C723C" stroke="#111214" strokeWidth="1" />
              ))}
            </>
          )}

          {plateKey === 'duffle' && (
            <>
              {/* Arched leather carry handles */}
              <path d="M 164 128 C 164 78 236 78 236 128" fill="none" stroke="#111214" strokeWidth="5" strokeLinecap="round" />
              <path d="M 164 128 C 164 78 236 78 236 128" fill="none" stroke="#30333A" strokeWidth="2" strokeLinecap="round" />
              {/* Main ballistic nylon cylinder body */}
              <rect x="86" y="124" width="228" height="106" rx="18" fill="#17191D" stroke="#111214" strokeWidth="1.6" />
              {/* Reinforced leather base panel */}
              <rect x="88" y="206" width="224" height="24" rx="8" fill="#0D0E10" stroke="#111214" strokeWidth="1" />
              {/* Dual vertical strap webbing */}
              <rect x="148" y="124" width="16" height="106" fill="#23262C" stroke="#111214" strokeWidth="0.9" />
              <rect x="236" y="124" width="16" height="106" fill="#23262C" stroke="#111214" strokeWidth="0.9" />
              {/* Top gunmetal zipper rail */}
              <line x1="106" y1="126" x2="294" y2="126" stroke="#A6ACB8" strokeWidth="1.8" strokeDasharray="3 2" />
              {/* Ventilated shoe tunnel end zip */}
              <line x1="110" y1="154" x2="110" y2="202" stroke="#8C723C" strokeWidth="1.6" />
              {/* Detachable crimson luggage tag */}
              <line x1="252" y1="138" x2="266" y2="152" stroke="#C8102E" strokeWidth="1.5" />
              <rect x="260" y="152" width="18" height="30" rx="2" fill="#C8102E" stroke="#111214" strokeWidth="1" />
            </>
          )}

          {plateKey === 'care_kit' && (
            <>
              {/* Cleaner foam pump bottle */}
              <rect x="114" y="128" width="58" height="108" rx="3" fill="#FFFFFF" stroke="#111214" strokeWidth="1.5" />
              <rect x="128" y="106" width="30" height="22" rx="2" fill="#141517" />
              <rect x="136" y="96" width="14" height="10" fill="#C8102E" />
              <rect x="124" y="156" width="38" height="48" fill="#F8F8F6" stroke="#C9CBC6" strokeWidth="0.9" />
              <line x1="132" y1="174" x2="154" y2="174" stroke="#C8102E" strokeWidth="2" />
              <line x1="134" y1="184" x2="152" y2="184" stroke="#111214" strokeWidth="1" />
              {/* Ribbed crew sock */}
              <path
                d="M 206 94 L 244 94 L 244 192 L 284 206 Q 294 212 290 226 Q 284 236 266 234 L 210 218 Q 204 212 206 196 Z"
                fill="#FFFFFF"
                stroke="#111214"
                strokeWidth="1.5"
                strokeLinejoin="round"
              />
              <line x1="206" y1="112" x2="244" y2="112" stroke="#C8102E" strokeWidth="3" />
              <line x1="206" y1="120" x2="244" y2="120" stroke="#111214" strokeWidth="1.4" />
              {/* Beechwood brush */}
              <rect x="108" y="236" width="90" height="10" rx="2" fill="#B89B72" stroke="#111214" strokeWidth="1.2" />
            </>
          )}
        </g>

        <text x="20" y="282" fontSize="9.5" fill="#787C82" fontFamily="IBM Plex Mono, monospace">
          ARSENAL STUDIO · {Math.round(((angleDeg % 360) + 360) % 360)}°
        </text>
        <text x="380" y="282" textAnchor="end" fontSize="9.5" fill="#787C82" fontFamily="IBM Plex Mono, monospace">
          FLAT SPEC
        </text>
      </svg>
    </div>
  );
}

export function ProductVisual({
  imageUrl,
  plateKey,
  alt,
  className = '',
  aspectClass = 'aspect-[4/3]',
  mode = 'photo',
  angleDeg = 0,
  accentHex,
  priority = false,
}: ProductVisualProps) {
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    setFailed(false);
  }, [imageUrl]);

  const safeImageUrl =
    imageUrl && ((imageUrl.startsWith('/') && !imageUrl.startsWith('//')) || imageUrl.startsWith('https://') || imageUrl.startsWith('http://'))
      ? imageUrl
      : undefined;
  const showPlate = mode === 'plate' || !safeImageUrl || failed;
  const webpUrl = toWebpUrl(safeImageUrl);

  return (
    <div className={`relative w-full overflow-hidden bg-[#EFEFEE] ${aspectClass} ${className}`}>
      {showPlate ? (
        <AtelierFlatSketch plateKey={plateKey} angleDeg={angleDeg} accentHex={accentHex} />
      ) : (
        <picture className="block w-full h-full">
          {webpUrl && <source srcSet={webpUrl} type="image/webp" />}
          <img
            src={safeImageUrl}
            alt={alt}
            width={960}
            height={717}
            referrerPolicy="no-referrer"
            loading={priority ? 'eager' : 'lazy'}
            decoding={priority ? 'sync' : 'async'}
            fetchPriority={priority ? 'high' : 'auto'}
            onError={() => setFailed(true)}
            className="w-full h-full object-cover object-center transition-transform duration-500 ease-[cubic-bezier(0.16,1,0.3,1)]"
          />
        </picture>
      )}
    </div>
  );
}
