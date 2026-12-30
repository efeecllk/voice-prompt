const token = (name) => `rgb(var(--${name}) / <alpha-value>)`;

/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,ts,jsx,tsx}'],
  theme: {
    // Values live in src/styles/index.css, where light and dark swap them
    colors: {
      transparent: 'transparent',
      current: 'currentColor',
      ground: token('ground'),
      card: token('card'),
      well: token('well'),
      line: token('line'),
      ink: token('ink'),
      muted: token('muted'),
      danger: token('danger'),
      good: token('good'),
      // Amber is reserved for the voice: microphone, waveform, caret and commands
      amber: token('amber'),
      'amber-ink': token('amber-ink'),
      // The display is dark in both themes, the HUD is the opposite of the theme
      display: token('display'),
      'display-raised': token('display-raised'),
      'display-ink': token('display-ink'),
      'display-muted': token('display-muted'),
    },
    fontFamily: {
      sans: ['-apple-system', 'BlinkMacSystemFont', 'Segoe UI', 'Ubuntu', 'Cantarell', 'sans-serif'],
      mono: ['ui-monospace', 'SF Mono', 'Menlo', 'Cascadia Mono', 'Ubuntu Mono', 'monospace'],
    },
    fontSize: {
      caption: ['11px', '15px'],
      label: ['12px', '16px'],
      body: ['13px', '19px'],
      title: ['15px', '20px'],
      hero: ['20px', '27px'],
    },
    extend: {
      keyframes: {
        caret: { '0%, 50%': { opacity: '1' }, '51%, 100%': { opacity: '0' } },
      },
      animation: { caret: 'caret 1.1s step-end infinite' },
    },
  },
  plugins: [],
};
