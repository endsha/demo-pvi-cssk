import type { CSSProperties } from 'react';
import { useTranslation } from 'react-i18next';

const LANG_STORAGE_KEY = 'app.lang';

type Lang = 'vi' | 'en';

const LANGS: { value: Lang; label: string }[] = [
  { value: 'vi', label: 'VI' },
  { value: 'en', label: 'EN' },
];

const PILL_W = 46;
/** §9: vùng chạm tối thiểu 44px — nút này có mặt trên mọi trang. */
const PILL_H = 44;
const PAD = 2;

export function LanguageToggle() {
  const { i18n } = useTranslation();
  const current: Lang = i18n.language.startsWith('en') ? 'en' : 'vi';
  const activeIndex = LANGS.findIndex((l) => l.value === current);

  const handleChange = (lang: Lang) => {
    if (lang === current) return;
    void i18n.changeLanguage(lang);
    localStorage.setItem(LANG_STORAGE_KEY, lang);
  };

  return (
    <div role="group" aria-label="Language" style={containerStyle}>
      <span
        aria-hidden
        style={{
          ...indicatorStyle,
          transform: `translateX(${activeIndex * PILL_W}px)`,
        }}
      />
      {LANGS.map(({ value, label }) => {
        const active = value === current;
        return (
          <button
            key={value}
            type="button"
            onClick={() => handleChange(value)}
            aria-pressed={active}
            style={{
              ...pillBaseStyle,
              color: active ? '#FFFFFF' : 'rgba(28,43,51,0.65)',
            }}
            onMouseEnter={(e) => {
              if (!active) e.currentTarget.style.color = '#1C2B33';
            }}
            onMouseLeave={(e) => {
              if (!active) e.currentTarget.style.color = 'rgba(28,43,51,0.65)';
            }}
          >
            {label}
          </button>
        );
      })}
    </div>
  );
}

const containerStyle: CSSProperties = {
  position: 'relative',
  display: 'inline-flex',
  padding: PAD,
  borderRadius: 100,
  background: '#F1F4F7',
  border: '1px solid rgba(28,43,51,0.08)',
};

const indicatorStyle: CSSProperties = {
  position: 'absolute',
  top: PAD,
  left: PAD,
  width: PILL_W,
  height: PILL_H,
  borderRadius: 100,
  background: '#0064E0',
  boxShadow: '0 2px 8px rgba(0,100,224,0.28), 0 1px 2px rgba(0,100,224,0.18)',
  transition: 'transform 320ms cubic-bezier(0.32, 0.72, 0, 1)',
  willChange: 'transform',
};

const pillBaseStyle: CSSProperties = {
  position: 'relative',
  zIndex: 1,
  width: PILL_W,
  height: PILL_H,
  border: 'none',
  background: 'transparent',
  fontFamily: 'inherit',
  fontSize: 13,
  fontWeight: 600,
  letterSpacing: '-0.14px',
  cursor: 'pointer',
  transition: 'color 220ms ease',
};
