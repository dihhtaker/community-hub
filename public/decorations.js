// 100 Free Procedural SVG Avatar Decorations + Custom Uploaded Ring Support
(function () {
  const categories = [
    // 1-20: Cat, Dog, Bunny, Fox, Bear & Wolf Ears
    { prefix: 'Cat Ears', type: 'catEars', variants: [
      ['Classic Black', '#22242a', '#f472b6'], ['Pastel Pink', '#f9a8d4', '#fdf2f8'],
      ['Snow Kitty', '#f8fafc', '#fda4af'], ['Cyber Neon', '#0f172a', '#22d3ee'],
      ['Gold Luxe', '#f59e0b', '#fef3c7'], ['Goth Crimson', '#18181b', '#ef4444'],
      ['Mint Cream', '#6ee7b7', '#ecfdf5'], ['Lavender', '#c084fc', '#faf5ff']
    ]},
    { prefix: 'Dog Ears', type: 'dogEars', variants: [
      ['Floppy Puppy', '#b45309', '#fde68a'], ['Golden Pup', '#f59e0b', '#fef08a'],
      ['Husky', '#475569', '#e2e8f0'], ['Chocolate Lab', '#5c3a21', '#d6b293'],
      ['Pastel Pup', '#f472b6', '#fbcfe8'], ['Midnight Hound', '#1e293b', '#818cf8']
    ]},
    { prefix: 'Bunny Ears', type: 'bunnyEars', variants: [
      ['Cotton White', '#ffffff', '#f9a8d4'], ['Soft Pink', '#fbcfe8', '#ffffff'],
      ['Starry Purple', '#a855f7', '#e9d5ff'], ['Midnight Bunny', '#1f2937', '#f43f5e']
    ]},
    { prefix: 'Fox Ears', type: 'foxEars', variants: [
      ['Autumn Fox', '#ea580c', '#fff7ed'], ['Arctic Fox', '#e0f2fe', '#7dd3fc']
    ]},

    // 21-38: Alien & Space
    { prefix: 'Alien Antennae', type: 'alien', variants: [
      ['Lime Martian', '#84cc16', '#bef264'], ['Cyan Probe', '#06b6d4', '#a5f3fc'],
      ['Magenta Cosmic', '#d946ef', '#f5d0fe'], ['Radioactive', '#22c55e', '#fde047'],
      ['Violet Star', '#8b5cf6', '#c4b5fd'], ['Solar Flare', '#f97316', '#fde047']
    ]},
    { prefix: 'Space Orbit', type: 'orbit', variants: [
      ['Saturn Gold', '#fbbf24', '#fef08a'], ['Nebula Cyan', '#22d3ee', '#818cf8'],
      ['Galaxy Pink', '#f472b6', '#c084fc'], ['Starlight', '#e2e8f0', '#38bdf8'],
      ['Eclipse Red', '#ef4444', '#fb923c'], ['Deep Space', '#6366f1', '#2dd4bf']
    ]},
    { prefix: 'UFO Beam', type: 'ufo', variants: [
      ['Classic UFO', '#94a3b8', '#4ade80'], ['Purple Saucer', '#a855f7', '#22d3ee'],
      ['Neon Saucer', '#14b8a6', '#fde047'], ['Dark Invader', '#334155', '#f43f5e'],
      ['Pink Saucer', '#ec4899', '#fbcfe8'], ['Gold Mothership', '#eab308', '#fef9c3']
    ]},

    // 39-62: Cute, Cozy & Nature
    { prefix: 'Cute Bow', type: 'bow', variants: [
      ['Strawberry', '#f43f5e', '#fecdd3'], ['Sky Ribbon', '#38bdf8', '#e0f2fe'],
      ['Lavender Bow', '#a855f7', '#f3e8ff'], ['Peach Puff', '#fb923c', '#ffedd5'],
      ['Mint Ribbon', '#34d399', '#d1fae5'], ['Velvet Black', '#27272a', '#f472b6']
    ]},
    { prefix: 'Sprout & Flowers', type: 'sprout', variants: [
      ['Tiny Sprout', '#4ade80', '#bbf7d0'], ['Sakura Blossom', '#f472b6', '#fce7f3'],
      ['Sunflower', '#eab308', '#78350f'], ['Daisy Chain', '#ffffff', '#fde047'],
      ['Bluebell', '#60a5fa', '#dbeafe'], ['Autumn Leaf', '#f97316', '#fca5a5']
    ]},
    { prefix: 'Cozy Hearts', type: 'hearts', variants: [
      ['Sweetheart', '#f43f5e', '#fda4af'], ['Candy Pop', '#ec4899', '#f9a8d4'],
      ['Pixel Love', '#ef4444', '#fca5a5'], ['Pastel Duo', '#c084fc', '#f472b6'],
      ['Ocean Hearts', '#06b6d4', '#67e8f9'], ['Gold Hearts', '#f59e0b', '#fde68a']
    ]},
    { prefix: 'Dreamy Clouds', type: 'clouds', variants: [
      ['Fluffy Sky', '#f8fafc', '#93c5fd'], ['Cotton Candy', '#fbcfe8', '#a5f3fc'],
      ['Rainy Cozy', '#94a3b8', '#38bdf8'], ['Sunset Cloud', '#fdba74', '#f472b6'],
      ['Starry Night', '#312e81', '#fde047'], ['Mint Cloud', '#a7f3d0', '#6ee7b7']
    ]},

    // 63-82: Halos, Horns & Royalty
    { prefix: 'Angel Halo', type: 'halo', variants: [
      ['Radiant Gold', '#fbbf24', '#fef9c3'], ['Pure White', '#ffffff', '#bae6fd'],
      ['Cyber Halo', '#22d3ee', '#a5f3fc'], ['Rose Angel', '#fb7185', '#ffe4e6'],
      ['Seraphic Purple', '#c084fc', '#f3e8ff']
    ]},
    { prefix: 'Devil Horns', type: 'horns', variants: [
      ['Crimson Imp', '#dc2626', '#fca5a5'], ['Obsidian', '#18181b', '#f43f5e'],
      ['Neon Demon', '#d946ef', '#22d3ee'], ['Frost Horns', '#38bdf8', '#e0f2fe'],
      ['Golden Horns', '#eab308', '#fef08a']
    ]},
    { prefix: 'Royal Crown', type: 'crown', variants: [
      ['King Gold', '#f59e0b', '#ef4444'], ['Crystal Queen', '#38bdf8', '#e0f2fe'],
      ['Emerald King', '#10b981', '#fde047'], ['Amethyst', '#9333ea', '#f472b6'],
      ['Shadow Crown', '#3f3f46', '#a855f7']
    ]},
    { prefix: 'Headphones', type: 'headphones', variants: [
      ['Gamer RGB', '#1e293b', '#22d3ee'], ['Bubblegum', '#ec4899', '#fbcfe8'],
      ['Studio Gold', '#27272a', '#fbbf24'], ['Cozy Cream', '#f5f5f4', '#fb923c'],
      ['Midnight Blue', '#1e3a8a', '#60a5fa']
    ]},

    // 83-100: Glowing Aura & Sparkle Rings
    { prefix: 'Aura Ring', type: 'ring', variants: [
      ['Neon Cyber', '#22d3ee', '#818cf8'], ['Sunset Glow', '#f97316', '#ec4899'],
      ['Toxic Lime', '#84cc16', '#22c55e'], ['Royal Gold', '#fbbf24', '#f59e0b'],
      ['Rose Quartz', '#f472b6', '#fda4af'], ['Frost Ice', '#38bdf8', '#bae6fd'],
      ['Phantom Violet', '#8b5cf6', '#c084fc'], ['Inferno', '#ef4444', '#f97316'],
      ['Emerald Mist', '#10b981', '#34d399'], ['Rainbow Prism', '#f43f5e', '#38bdf8'],
      ['Starlight Sparkle', '#fde047', '#ffffff'], ['Vaporwave', '#ec4899', '#22d3ee'],
      ['Midnight Pulse', '#6366f1', '#312e81'], ['Cherry Soda', '#e11d48', '#fda4af'],
      ['Peach Fizz', '#fb923c', '#fde68a'], ['Glacier Mint', '#2dd4bf', '#a5f3fc'],
      ['Honeycomb', '#eab308', '#fef08a'], ['Moonbeam', '#cbd5e1', '#94a3b8']
    ]}
  ];

  const DECORATIONS = [];
  let idx = 1;
  for (const cat of categories) {
    for (const [label, c1, c2] of cat.variants) {
      if (idx > 100) break;
      DECORATIONS.push({
        id: 'dec_' + idx,
        name: `${cat.prefix}: ${label}`,
        type: cat.type,
        c1,
        c2
      });
      idx++;
    }
  }

  function buildSvgForDecoration(d) {
    const { type, c1, c2 } = d;
    switch (type) {
      case 'catEars':
        return `<svg viewBox="0 0 120 120" class="dec-svg">
          <polygon points="18,44 26,8 50,28" fill="${c1}" stroke="#0003" stroke-width="2" stroke-linejoin="round"/>
          <polygon points="24,38 28,16 43,29" fill="${c2}"/>
          <polygon points="102,44 94,8 70,28" fill="${c1}" stroke="#0003" stroke-width="2" stroke-linejoin="round"/>
          <polygon points="96,38 92,16 77,29" fill="${c2}"/>
          <circle cx="60" cy="60" r="46" fill="none" stroke="${c1}" stroke-width="3" opacity="0.7"/>
        </svg>`;
      case 'dogEars':
        return `<svg viewBox="0 0 120 120" class="dec-svg">
          <ellipse cx="16" cy="54" rx="13" ry="26" transform="rotate(18 16 54)" fill="${c1}" stroke="#0004" stroke-width="2"/>
          <ellipse cx="16" cy="56" rx="7" ry="17" transform="rotate(18 16 56)" fill="${c2}" opacity="0.7"/>
          <ellipse cx="104" cy="54" rx="13" ry="26" transform="rotate(-18 104 54)" fill="${c1}" stroke="#0004" stroke-width="2"/>
          <ellipse cx="104" cy="56" rx="7" ry="17" transform="rotate(-18 104 56)" fill="${c2}" opacity="0.7"/>
          <circle cx="60" cy="60" r="45" fill="none" stroke="${c2}" stroke-width="3" opacity="0.65"/>
        </svg>`;
      case 'bunnyEars':
        return `<svg viewBox="0 0 120 120" class="dec-svg">
          <ellipse cx="38" cy="20" rx="9" ry="22" transform="rotate(-12 38 20)" fill="${c1}" stroke="#0003" stroke-width="1.5"/>
          <ellipse cx="38" cy="21" rx="4.5" ry="14" transform="rotate(-12 38 21)" fill="${c2}"/>
          <ellipse cx="82" cy="20" rx="9" ry="22" transform="rotate(12 82 20)" fill="${c1}" stroke="#0003" stroke-width="1.5"/>
          <ellipse cx="82" cy="21" rx="4.5" ry="14" transform="rotate(12 82 21)" fill="${c2}"/>
          <circle cx="60" cy="60" r="46" fill="none" stroke="${c2}" stroke-width="3" opacity="0.75"/>
        </svg>`;
      case 'foxEars':
        return `<svg viewBox="0 0 120 120" class="dec-svg">
          <polygon points="14,48 20,4 50,26" fill="${c1}" stroke="#0003" stroke-width="2"/>
          <polygon points="22,38 24,13 42,27" fill="${c2}"/>
          <polygon points="106,48 100,4 70,26" fill="${c1}" stroke="#0003" stroke-width="2"/>
          <polygon points="98,38 96,13 78,27" fill="${c2}"/>
          <circle cx="60" cy="60" r="46" fill="none" stroke="${c1}" stroke-width="3.5" stroke-dasharray="10 4"/>
        </svg>`;
      case 'alien':
        return `<svg viewBox="0 0 120 120" class="dec-svg">
          <path d="M36 24 Q24 6 20 8" stroke="${c1}" stroke-width="4" fill="none" stroke-linecap="round"/>
          <circle cx="19" cy="9" r="6" fill="${c2}" stroke="${c1}" stroke-width="2"/>
          <path d="M84 24 Q96 6 100 8" stroke="${c1}" stroke-width="4" fill="none" stroke-linecap="round"/>
          <circle cx="101" cy="9" r="6" fill="${c2}" stroke="${c1}" stroke-width="2"/>
          <circle cx="60" cy="60" r="46" fill="none" stroke="${c1}" stroke-width="3" filter="drop-shadow(0 0 4px ${c2})"/>
        </svg>`;
      case 'orbit':
        return `<svg viewBox="0 0 120 120" class="dec-svg">
          <ellipse cx="60" cy="60" rx="56" ry="18" transform="rotate(-22 60 60)" fill="none" stroke="${c1}" stroke-width="3.5" opacity="0.9"/>
          <circle cx="16" cy="76" r="5" fill="${c2}"/>
          <circle cx="104" cy="43" r="4" fill="${c1}"/>
          <circle cx="60" cy="60" r="45" fill="none" stroke="${c2}" stroke-width="2" opacity="0.6"/>
        </svg>`;
      case 'ufo':
        return `<svg viewBox="0 0 120 120" class="dec-svg">
          <ellipse cx="60" cy="14" rx="18" ry="6" fill="${c1}"/>
          <path d="M50 13 A10 8 0 0 1 70 13" fill="${c2}"/>
          <polygon points="48,19 72,19 84,36 36,36" fill="${c2}" opacity="0.35"/>
          <circle cx="60" cy="60" r="46" fill="none" stroke="${c2}" stroke-width="3" stroke-dasharray="8 5"/>
        </svg>`;
      case 'bow':
        return `<svg viewBox="0 0 120 120" class="dec-svg">
          <polygon points="60,18 36,6 40,26" fill="${c1}"/>
          <polygon points="60,18 84,6 80,26" fill="${c1}"/>
          <circle cx="60" cy="18" r="6" fill="${c2}"/>
          <circle cx="60" cy="60" r="46" fill="none" stroke="${c1}" stroke-width="3" opacity="0.8"/>
        </svg>`;
      case 'sprout':
        return `<svg viewBox="0 0 120 120" class="dec-svg">
          <path d="M60 22 Q60 10 60 6" stroke="${c1}" stroke-width="3.5" fill="none"/>
          <ellipse cx="49" cy="11" rx="10" ry="6" transform="rotate(-25 49 11)" fill="${c1}"/>
          <ellipse cx="71" cy="11" rx="10" ry="6" transform="rotate(25 71 11)" fill="${c2}"/>
          <circle cx="60" cy="60" r="46" fill="none" stroke="${c1}" stroke-width="3" opacity="0.75"/>
        </svg>`;
      case 'hearts':
        return `<svg viewBox="0 0 120 120" class="dec-svg">
          <text x="14" y="28" font-size="18" fill="${c1}">❤</text>
          <text x="90" y="28" font-size="18" fill="${c2}">❤</text>
          <text x="52" y="114" font-size="16" fill="${c1}">💖</text>
          <circle cx="60" cy="60" r="46" fill="none" stroke="${c1}" stroke-width="3" stroke-dasharray="6 4"/>
        </svg>`;
      case 'clouds':
        return `<svg viewBox="0 0 120 120" class="dec-svg">
          <circle cx="24" cy="24" r="10" fill="${c1}"/><circle cx="35" cy="22" r="11" fill="${c1}"/><circle cx="44" cy="25" r="8" fill="${c1}"/>
          <circle cx="80" cy="96" r="9" fill="${c2}"/><circle cx="91" cy="94" r="10" fill="${c2}"/>
          <circle cx="60" cy="60" r="45" fill="none" stroke="${c2}" stroke-width="3" opacity="0.75"/>
        </svg>`;
      case 'halo':
        return `<svg viewBox="0 0 120 120" class="dec-svg">
          <ellipse cx="60" cy="12" rx="28" ry="7" fill="none" stroke="${c1}" stroke-width="4.5" filter="drop-shadow(0 0 5px ${c2})"/>
          <circle cx="60" cy="60" r="46" fill="none" stroke="${c2}" stroke-width="2.5" opacity="0.7"/>
        </svg>`;
      case 'horns':
        return `<svg viewBox="0 0 120 120" class="dec-svg">
          <path d="M28 32 Q12 12 22 4 Q32 16 38 24 Z" fill="${c1}"/>
          <path d="M92 32 Q108 12 98 4 Q88 16 82 24 Z" fill="${c1}"/>
          <circle cx="60" cy="60" r="46" fill="none" stroke="${c2}" stroke-width="3" opacity="0.8"/>
        </svg>`;
      case 'crown':
        return `<svg viewBox="0 0 120 120" class="dec-svg">
          <polygon points="36,24 38,6 50,16 60,4 70,16 82,6 84,24" fill="${c1}" stroke="#0003" stroke-width="1.5"/>
          <circle cx="60" cy="14" r="3" fill="${c2}"/>
          <circle cx="60" cy="60" r="46" fill="none" stroke="${c1}" stroke-width="3"/>
        </svg>`;
      case 'headphones':
        return `<svg viewBox="0 0 120 120" class="dec-svg">
          <path d="M16 58 A44 44 0 0 1 104 58" fill="none" stroke="${c1}" stroke-width="6"/>
          <rect x="7" y="46" width="12" height="26" rx="6" fill="${c1}" stroke="${c2}" stroke-width="2"/>
          <rect x="101" y="46" width="12" height="26" rx="6" fill="${c1}" stroke="${c2}" stroke-width="2"/>
        </svg>`;
      default: // ring
        return `<svg viewBox="0 0 120 120" class="dec-svg">
          <defs><linearGradient id="g_${d.id}" x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stop-color="${c1}"/><stop offset="100%" stop-color="${c2}"/>
          </linearGradient></defs>
          <circle cx="60" cy="60" r="48" fill="none" stroke="url(#g_${d.id})" stroke-width="5"/>
          <circle cx="22" cy="24" r="3.5" fill="${c2}"/><circle cx="98" cy="96" r="3.5" fill="${c1}"/>
        </svg>`;
    }
  }

  window.AVATAR_DECORATIONS = DECORATIONS;

  window.renderDecorationHTML = function (user) {
    if (user && user.customDecoration) {
      return `<img src="${user.customDecoration}" class="dec-custom-img" alt="" />`;
    }
    const id = user && user.decorationId;
    if (!id || id === 'none') return '';
    const dec = DECORATIONS.find((d) => d.id === id);
    return dec ? buildSvgForDecoration(dec) : '';
  };
})();
