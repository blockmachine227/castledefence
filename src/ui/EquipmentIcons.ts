import type { EquipmentId } from '../types/item';

/**
 * 40 unique, simple, outline-free flat/layered SVG icons (24x24 viewBox)
 * designed to stay crisp from 14px material pills up to 30px inventory cards.
 */
export const EQUIPMENT_ICON_SVGS: Record<EquipmentId, string> = {
  // ─── attack (맹공 · red) ───────────────────────────────────────────────
  berserker_axe: `<svg viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg">
    <path d="M5 19L15.5 8.5" stroke="#d97706" stroke-width="2.6" stroke-linecap="round"/>
    <path d="M13 5C17 4.2 20.5 6.8 20.8 11C18.2 9.8 16.5 10.6 15.2 12L12 8.8C13.4 7.5 14.2 5.8 13 5Z" fill="#ef4444"/>
    <path d="M12.2 8.6L15.4 11.8C14.1 13.1 12.4 14.2 11 16C7.6 15.7 5.2 12.8 5.8 9C7.8 9.6 9.8 9.2 11.1 7.9L12.2 8.6Z" fill="#f87171"/>
    <path d="M16.2 6.5C18 6.8 19.3 8 19.6 9.6C18.3 8.9 17.1 8.9 15.8 9.2L14.5 7.9C15.1 7.3 15.6 6.7 16.2 6.5Z" fill="#fca5a5"/>
    <circle cx="13.8" cy="10.2" r="1.3" fill="#fde047"/>
  </svg>`,

  assassin_dagger: `<svg viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg">
    <path d="M20.5 3.5C16.5 4.8 12.4 7.8 9.2 11.2L12.2 14.2C15.8 11.2 18.8 7.4 20.5 3.5Z" fill="#e2e8f0"/>
    <path d="M20.5 3.5C17.4 6.4 14.3 9.7 11.2 13.2L12.2 14.2C15.8 11.2 18.8 7.4 20.5 3.5Z" fill="#f87171"/>
    <path d="M7.6 10.4L13.6 16.4L12.2 17.8L6.2 11.8L7.6 10.4Z" fill="#fbbf24"/>
    <path d="M8.8 14.4L5.2 18L6 18.8L9.6 15.2L8.8 14.4Z" fill="#991b1b"/>
    <circle cx="4.5" cy="19.5" r="1.8" fill="#ef4444"/>
    <circle cx="4.1" cy="19.1" r="0.6" fill="#fecaca"/>
  </svg>`,

  titan_gauntlet: `<svg viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg">
    <path d="M5 14C5 10 7.5 6 11.5 6H17.5C19 6 20 7.2 20 8.8V14.5C20 16.5 18.5 18 16.5 18H8.5C6.5 18 5 16.5 5 14.5V14Z" fill="#b91c1c"/>
    <rect x="8.5" y="7.5" width="3" height="5.2" rx="1.2" fill="#f87171"/>
    <rect x="12.2" y="6.8" width="3" height="5.9" rx="1.2" fill="#fca5a5"/>
    <rect x="15.9" y="7.8" width="2.8" height="4.9" rx="1.2" fill="#f87171"/>
    <rect x="6" y="13.8" width="13.2" height="2.4" rx="1.2" fill="#ef4444"/>
    <rect x="7" y="18.2" width="11" height="3.2" rx="1.2" fill="#f59e0b"/>
  </svg>`,

  shadow_step_charm: `<svg viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg">
    <polygon points="12,2.5 18.5,8.5 16.5,20.5 7.5,20.5 5.5,8.5" fill="#7f1d1d"/>
    <path d="M6.2 6.8L17.2 17.8L15.6 19.4L4.6 8.4L6.2 6.8Z" fill="#fca5a5"/>
    <path d="M17.8 6.8L6.8 17.8L8.4 19.4L19.4 8.4L17.8 6.8Z" fill="#e2e8f0"/>
    <path d="M12 5.2L14.2 11L12 16.8L9.8 11L12 5.2Z" fill="#ef4444"/>
    <circle cx="12" cy="11" r="1.7" fill="#fef08a"/>
  </svg>`,

  fusion_warlord_blade: `<svg viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg">
    <polygon points="12,1.5 14.8,6.5 13.8,15.5 10.2,15.5 9.2,6.5" fill="#fef08a"/>
    <polygon points="12,2.8 13.9,7 12.9,15.2 12,15.2" fill="#f87171"/>
    <path d="M4 13.2L8.8 12.2L12 14.8L15.2 12.2L20 13.2L16.5 16.8L12 16.2L7.5 16.8L4 13.2Z" fill="#f59e0b"/>
    <rect x="10.7" y="16.2" width="2.6" height="4.4" rx="0.8" fill="#b91c1c"/>
    <polygon points="12,22.8 9.8,20.4 14.2,20.4" fill="#fbbf24"/>
    <circle cx="12" cy="14.5" r="1.9" fill="#ef4444"/>
    <circle cx="12" cy="14.5" r="0.9" fill="#fef9c3"/>
  </svg>`,

  // ─── defense (수호 · blue) ──────────────────────────────────────────────
  guardian_cuirass: `<svg viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg">
    <path d="M7.5 4.2L10 6.2H14L16.5 4.2L20.5 7.2L18.2 11.4L16.8 10.6L16.2 19.5C13.8 21 10.2 21 7.8 19.5L7.2 10.6L5.8 11.4L3.5 7.2L7.5 4.2Z" fill="#3b82f6"/>
    <path d="M12 6.2H14L16.5 4.2L20.5 7.2L18.2 11.4L16.8 10.6L16.2 19.5C14.8 20.4 13.4 20.8 12 20.8V6.2Z" fill="#60a5fa"/>
    <path d="M10.8 8.2H13.2L12.7 17.5L12 18.4L11.3 17.5L10.8 8.2Z" fill="#bfdbfe"/>
  </svg>`,

  iron_resolve_plate: `<svg viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg">
    <rect x="4.5" y="3" width="15" height="14.5" rx="2.2" fill="#2563eb"/>
    <path d="M4.5 15.5H19.5V17.5C19.5 19.6 15.8 21.4 12 22C8.2 21.4 4.5 19.6 4.5 17.5V15.5Z" fill="#1d4ed8"/>
    <rect x="6" y="7" width="12" height="2" rx="1" fill="#93c5fd"/>
    <rect x="6" y="13" width="12" height="2" rx="1" fill="#93c5fd"/>
    <rect x="11" y="4.2" width="2" height="16.2" rx="1" fill="#60a5fa"/>
    <circle cx="12" cy="11" r="2.2" fill="#e0f2fe"/>
  </svg>`,

  runic_mantle: `<svg viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg">
    <path d="M12 2.8C9.2 2.8 7.5 5 6.8 7.5L3.8 20.4C7.2 21.6 16.8 21.6 20.2 20.4L17.2 7.5C16.5 5 14.8 2.8 12 2.8Z" fill="#1e40af"/>
    <path d="M12 3C13.6 3 15 4.4 15.7 6.8L12 10.6L8.3 6.8C9 4.4 10.4 3 12 3Z" fill="#3b82f6"/>
    <path d="M8.5 10L12 19.8L15.5 10L12 11.4L8.5 10Z" fill="#60a5fa"/>
    <polygon points="12,8.2 14.3,10.6 12,13 9.7,10.6" fill="#7dd3fc"/>
    <circle cx="12" cy="10.6" r="1" fill="#f0f9ff"/>
  </svg>`,

  eclipse_cuirass: `<svg viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg">
    <circle cx="12" cy="12" r="9.2" fill="#60a5fa" opacity="0.32"/>
    <circle cx="12" cy="12" r="7.2" fill="#93c5fd"/>
    <circle cx="14.2" cy="10.8" r="6.1" fill="#1e3a8a"/>
    <path d="M5.6 10.2C4.7 13.8 6.8 17.5 10.4 18.6C8.1 16.8 7.2 13.4 8.2 10.2C7.4 10.1 6.5 10.1 5.6 10.2Z" fill="#e0f2fe"/>
    <circle cx="18.2" cy="6.4" r="1.1" fill="#dbeafe"/>
  </svg>`,

  fusion_aegis_fortress: `<svg viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg">
    <path d="M2.2 8.2C4.8 7.2 6.8 8.4 7.8 10.6L5.8 14.2C3.8 13 2.5 10.8 2.2 8.2Z" fill="#fde047"/>
    <path d="M21.8 8.2C19.2 7.2 17.2 8.4 16.2 10.6L18.2 14.2C20.2 13 21.5 10.8 21.8 8.2Z" fill="#fde047"/>
    <path d="M12 2.5L18.8 5.2V12.2C18.8 16.8 15.8 20.1 12 21.8C8.2 20.1 5.2 16.8 5.2 12.2V5.2L12 2.5Z" fill="#2563eb"/>
    <path d="M12 4.6L16.8 6.5V11.8C16.8 15.2 14.6 17.9 12 19.3C9.4 17.9 7.2 15.2 7.2 11.8V6.5L12 4.6Z" fill="#60a5fa"/>
    <polygon points="12,7.2 13.4,10.3 16.7,10.6 14.2,12.8 14.9,16.1 12,14.4 9.1,16.1 9.8,12.8 7.3,10.6 10.6,10.3" fill="#fbbf24"/>
  </svg>`,

  // ─── arcane (마력 · sky/cyan) ───────────────────────────────────────────
  sapphire_chalice: `<svg viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg">
    <path d="M6.2 6.8H17.8L16.2 12.5C15.5 14.8 13.9 16 12 16C10.1 16 8.5 14.8 7.8 12.5L6.2 6.8Z" fill="#0284c7"/>
    <ellipse cx="12" cy="6.8" rx="5.8" ry="1.8" fill="#7dd3fc"/>
    <ellipse cx="12" cy="7.2" rx="4.2" ry="1.1" fill="#38bdf8"/>
    <rect x="10.7" y="15.5" width="2.6" height="3.8" fill="#0ea5e9"/>
    <rect x="7.8" y="19" width="8.4" height="2.2" rx="1.1" fill="#38bdf8"/>
    <polygon points="12,2 12.8,4 14.8,4.6 12.8,5.2 12,7.2 11.2,5.2 9.2,4.6 11.2,4" fill="#e0f2fe"/>
  </svg>`,

  mana_font_ring: `<svg viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg">
    <circle cx="12" cy="14.2" r="6.2" stroke="#38bdf8" stroke-width="2.8"/>
    <circle cx="12" cy="14.2" r="6.2" stroke="#bae6fd" stroke-width="0.9" stroke-dasharray="10 29" stroke-dashoffset="-14"/>
    <path d="M12 2.2C14.2 5.4 15.8 7 15.8 8.8C15.8 10.7 14.1 12 12 12C9.9 12 8.2 10.7 8.2 8.8C8.2 7 9.8 5.4 12 2.2Z" fill="#0ea5e9"/>
    <path d="M12 4.2C13.2 6 14 7.1 14 8.2C14 9.3 13.1 10.2 12 10.2V4.2Z" fill="#e0f2fe"/>
  </svg>`,

  celestial_mana_stone: `<svg viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg">
    <polygon points="12,2 18.2,7.5 16.5,18.2 12,22 7.5,18.2 5.8,7.5" fill="#0284c7"/>
    <polygon points="12,2 18.2,7.5 12,11.2 5.8,7.5" fill="#7dd3fc"/>
    <polygon points="12,11.2 18.2,7.5 16.5,18.2 12,22" fill="#38bdf8"/>
    <polygon points="12,5.6 15,8.4 12,16.5 9,8.4" fill="#e0f2fe" opacity="0.85"/>
  </svg>`,

  archmage_orb: `<svg viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg">
    <ellipse cx="12" cy="12" rx="9.5" ry="3.4" transform="rotate(-26 12 12)" stroke="#7dd3fc" stroke-width="1.6"/>
    <ellipse cx="12" cy="12" rx="9.5" ry="3.4" transform="rotate(28 12 12)" stroke="#38bdf8" stroke-width="1.6"/>
    <circle cx="12" cy="12" r="5.8" fill="#0284c7"/>
    <circle cx="10.4" cy="10.2" r="3" fill="#7dd3fc"/>
    <circle cx="9.6" cy="9.4" r="1.2" fill="#f0f9ff"/>
  </svg>`,

  fusion_eternal_grimoire: `<svg viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg">
    <path d="M2.5 9.2C5.8 7.8 9.2 8.2 12 10.2C14.8 8.2 18.2 7.8 21.5 9.2V19.6C18.2 18.2 14.8 18.6 12 20.6C9.2 18.6 5.8 18.2 2.5 19.6V9.2Z" fill="#0284c7"/>
    <path d="M4.2 10.2C6.8 9.2 9.4 9.6 11.4 11.2V18.4C9.4 17 6.8 16.7 4.2 17.7V10.2Z" fill="#e0f2fe"/>
    <path d="M19.8 10.2C17.2 9.2 14.6 9.6 12.6 11.2V18.4C14.6 17 17.2 16.7 19.8 17.7V10.2Z" fill="#bae6fd"/>
    <path d="M11.1 10.6H12.9V21.5L12 20.4L11.1 21.5V10.6Z" fill="#fbbf24"/>
    <polygon points="12,1.8 13.1,4.6 16,5.2 13.6,6.8 14,9.6 12,8 10,9.6 10.4,6.8 8,5.2 10.9,4.6" fill="#fde047"/>
  </svg>`,

  // ─── vitality (흡혈·생존 · rose/crimson) ────────────────────────────────
  vampiric_fang: `<svg viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg">
    <path d="M4.5 5.2H19.5V8.4C17.5 7.4 16 7.4 14.5 8.4H9.5C8 7.4 6.5 7.4 4.5 8.4V5.2Z" fill="#be123c"/>
    <path d="M6.4 7.6H10.2L8.1 16.4L6.4 7.6Z" fill="#fef2f2"/>
    <path d="M13.8 7.6H17.6L15.9 16.4L13.8 7.6Z" fill="#ffe4e6"/>
    <path d="M12 13.6C13.6 16 14.6 17.4 14.6 18.8C14.6 20.4 13.4 21.6 12 21.6C10.6 21.6 9.4 20.4 9.4 18.8C9.4 17.4 10.4 16 12 13.6Z" fill="#f43f5e"/>
    <circle cx="11.2" cy="18.6" r="0.8" fill="#fecdd3"/>
  </svg>`,

  soul_reaper_relic: `<svg viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg">
    <path d="M16.8 4.4L7.2 21" stroke="#fda4af" stroke-width="2.2" stroke-linecap="round"/>
    <path d="M17.2 4.2C11.2 2.4 5.2 4.8 3.2 10.8C6.6 8.6 10.8 7.8 15.2 8.8L17.2 4.2Z" fill="#e2e8f0"/>
    <path d="M17.2 4.2C12.2 3.8 7.8 5.8 5.6 9.5C9 8.2 12.2 8 15.2 8.8L17.2 4.2Z" fill="#f43f5e"/>
    <circle cx="17.8" cy="14.2" r="2.8" fill="#fb7185"/>
    <circle cx="17.8" cy="14.2" r="1.3" fill="#fff1f2"/>
  </svg>`,

  parasitic_carapace: `<svg viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg">
    <path d="M4.2 15C4.2 9.8 7.6 6.2 12 6.2C16.4 6.2 19.8 9.8 19.8 15C17.4 16.4 14.8 16.8 12 16.8C9.2 16.8 6.6 16.4 4.2 15Z" fill="#9f1239"/>
    <ellipse cx="9.2" cy="11.2" rx="2.1" ry="1.6" fill="#fb7185"/>
    <ellipse cx="14.8" cy="12" rx="1.7" ry="1.3" fill="#fda4af"/>
    <circle cx="12" cy="14.5" r="1.2" fill="#f43f5e"/>
    <circle cx="6.2" cy="5.2" r="1.8" fill="#fb7185"/>
    <circle cx="12.5" cy="3.2" r="1.4" fill="#fda4af"/>
    <circle cx="18.6" cy="5.8" r="2" fill="#f43f5e"/>
    <rect x="8.2" y="16.4" width="7.6" height="4.4" rx="2.2" fill="#e11d48"/>
  </svg>`,

  rewind_ring: `<svg viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg">
    <path d="M6.4 15.8A7.2 7.2 0 1 0 6.8 7.8" stroke="#f43f5e" stroke-width="2.6" stroke-linecap="round"/>
    <polygon points="4.8,10.6 5.2,4.2 10.6,7.6" fill="#fb7185"/>
    <polygon points="12,8.4 14.8,12 12,15.6 9.2,12" fill="#fda4af"/>
    <circle cx="12" cy="12" r="1.2" fill="#fff1f2"/>
  </svg>`,

  fusion_crimson_heart: `<svg viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg">
    <path d="M12 20.8C12 20.8 3.6 15.4 3.6 9.2C3.6 6.2 5.9 4 8.7 4C10.4 4 11.4 4.9 12 6C12.6 4.9 13.6 4 15.3 4C18.1 4 20.4 6.2 20.4 9.2C20.4 15.4 12 20.8 12 20.8Z" fill="#e11d48"/>
    <path d="M12 6C12.6 4.9 13.6 4 15.3 4C18.1 4 20.4 6.2 20.4 9.2C20.4 15.4 12 20.8 12 20.8V6Z" fill="#f43f5e"/>
    <polygon points="12,8 14.5,11.6 12,15.8 9.5,11.6" fill="#fbbf24"/>
    <polygon points="12,9.6 13.4,11.6 12,14.2 10.6,11.6" fill="#fef08a"/>
    <circle cx="7.4" cy="7.6" r="1.4" fill="#fecdd3"/>
  </svg>`,

  // ─── elemental (원소 · orange) ──────────────────────────────────────────
  inferno_cloak: `<svg viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg">
    <path d="M4.2 20.2L7.4 10.4H16.6L19.8 20.2C14.8 21.8 9.2 21.8 4.2 20.2Z" fill="#c2410c"/>
    <path d="M12 2.4C14.8 5.8 17.4 7.8 17.4 11.6C17.4 14.8 15 17 12 17C9 17 6.6 14.8 6.6 11.6C6.6 9.4 7.8 7.8 9.2 6.8C9 8.2 9.6 9 10.4 9.2C9.8 6.8 10.8 4.4 12 2.4Z" fill="#fb923c"/>
    <path d="M12 7.8C13.6 9.8 14.8 11 14.8 12.8C14.8 14.4 13.6 15.6 12 15.6C10.4 15.6 9.2 14.4 9.2 12.8C9.2 11 10.4 9.8 12 7.8Z" fill="#fde047"/>
  </svg>`,

  thunder_armor: `<svg viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg">
    <polygon points="12,2.4 19.6,6.8 19.6,17.2 12,21.6 4.4,17.2 4.4,6.8" fill="#ea580c"/>
    <polygon points="12,4.4 17.8,7.8 17.8,16.2 12,19.6 6.2,16.2 6.2,7.8" fill="#9a3412"/>
    <polygon points="13.4,4.8 7.4,13.1 11.8,13.1 10.4,19.6 16.8,10.6 12.4,10.6" fill="#fde047"/>
    <polygon points="12.9,6.8 9.4,11.9 12.6,11.9 11.8,15.8 15.1,10.8 12,10.8" fill="#fef9c3"/>
  </svg>`,

  earthshaker_gauntlet: `<svg viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg">
    <polygon points="4.2,18.2 5.4,9.8 11.2,4.2 18.6,6.8 20.2,15.6 15.4,20.4 7.4,20.4" fill="#b45309"/>
    <polygon points="11.2,4.2 18.6,6.8 14.4,12.4 8.8,10.6" fill="#fb923c"/>
    <polygon points="5.4,9.8 8.8,10.6 10.6,16.2 4.2,18.2" fill="#d97706"/>
    <polygon points="14.4,12.4 20.2,15.6 15.4,20.4 12.6,16.6" fill="#f59e0b"/>
    <path d="M11.6 7.4L9.8 12L12.8 13.8L11.2 19.2" stroke="#fde047" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/>
  </svg>`,

  vital_bloom_heart: `<svg viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg">
    <path d="M12 13.8C7 13.6 3.5 11.8 2.8 8.6C5.6 8.2 8.2 9.4 10 11.2L12 13.8Z" fill="#fb923c"/>
    <path d="M12 13.8C17 13.6 20.5 11.8 21.2 8.6C18.4 8.2 15.8 9.4 14 11.2L12 13.8Z" fill="#fb923c"/>
    <path d="M12 13.8C8 11.4 6.2 8 6.8 4.4C9.4 5.2 11.2 7.4 12 10.4L12 13.8Z" fill="#fdba74"/>
    <path d="M12 13.8C16 11.4 17.8 8 17.2 4.4C14.6 5.2 12.8 7.4 12 10.4L12 13.8Z" fill="#fdba74"/>
    <path d="M12 14.2C9.6 10.4 9.6 5.8 12 2.4C14.4 5.8 14.4 10.4 12 14.2Z" fill="#f97316"/>
    <path d="M4.6 16.4C7.8 15 16.2 15 19.4 16.4C17.4 19.4 14.8 20.8 12 20.8C9.2 20.8 6.6 19.4 4.6 16.4Z" fill="#22c55e"/>
    <circle cx="12" cy="11.8" r="2.2" fill="#fde047"/>
  </svg>`,

  fusion_primordial_core: `<svg viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg">
    <circle cx="12" cy="12" r="8.2" stroke="#fdba74" stroke-width="1.3" stroke-dasharray="4 3"/>
    <circle cx="12" cy="4.2" r="2.7" fill="#ef4444"/>
    <circle cx="19.8" cy="12" r="2.7" fill="#fde047"/>
    <circle cx="12" cy="19.8" r="2.7" fill="#d97706"/>
    <circle cx="4.2" cy="12" r="2.7" fill="#22c55e"/>
    <circle cx="12" cy="12" r="4.3" fill="#fb923c"/>
    <circle cx="12" cy="12" r="2.1" fill="#fef9c3"/>
  </svg>`,

  // ─── precision (정밀·기동 · emerald/green) ──────────────────────────────
  winged_boots: `<svg viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg">
    <path d="M9.8 6.2H15.2V14.2C15.2 15.8 16.4 16.6 18.2 16.6H19.4C20.4 16.6 21 17.3 21 18.4V19.6H9.8V6.2Z" fill="#16a34a"/>
    <path d="M9.8 17.4H21V19.6H9.8V17.4Z" fill="#86efac"/>
    <path d="M9.8 10.6C6.4 10.6 4 8.6 2.8 5.2C5.2 5.4 7.4 6.6 9.8 8.6V10.6Z" fill="#4ade80"/>
    <path d="M9.8 13.8C6.6 13.8 4.4 12 3.2 9.4C5.4 9.6 7.4 10.4 9.8 12V13.8Z" fill="#bbf7d0"/>
    <rect x="9.8" y="6.2" width="5.4" height="2" rx="0.8" fill="#86efac"/>
  </svg>`,

  wanderer_compass: `<svg viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg">
    <path d="M5.5 6.8C8 4.4 16 4.4 18.5 6.8L20.4 18.2C17.8 19.8 15.2 18.4 12.6 20C10.2 18.4 6.6 19.8 3.6 18.2L5.5 6.8Z" fill="#16a34a" opacity="0.45"/>
    <path d="M7.6 5.6C9.6 3.8 14.4 3.8 16.4 5.6L18.4 19C15.8 20.6 13.8 18.2 11.8 20C9.8 18.2 7.8 20.6 5.6 19L7.6 5.6Z" fill="#4ade80" opacity="0.72"/>
    <path d="M9.6 5.4H14.4L13.4 9.6L12 10.6L10.6 9.6L9.6 5.4Z" fill="#bbf7d0"/>
    <path d="M3 10.8C5.4 9.8 7.8 10.2 9.4 11.2" stroke="#dcfce7" stroke-width="1.5" stroke-linecap="round"/>
    <path d="M14.8 13.4C16.8 12.6 19.2 12.8 21.2 13.8" stroke="#bbf7d0" stroke-width="1.5" stroke-linecap="round"/>
    <circle cx="12" cy="7.2" r="1.2" fill="#f0fdf4"/>
  </svg>`,

  eagle_eye_sight: `<svg viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg">
    <path d="M2.4 12C5 7.4 8.4 5.4 12 5.4C15.6 5.4 19 7.4 21.6 12C19 16.6 15.6 18.6 12 18.6C8.4 18.6 5 16.6 2.4 12Z" fill="#15803d"/>
    <circle cx="12" cy="12" r="4.6" fill="#4ade80"/>
    <circle cx="12" cy="12" r="2.2" fill="#f0fdf4"/>
    <path d="M12 2.4V6.2M12 17.8V21.6M2.4 12H6.2M17.8 12H21.6" stroke="#86efac" stroke-width="1.6" stroke-linecap="round"/>
  </svg>`,

  refraction_prism: `<svg viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg">
    <path d="M2.2 13.4L9.2 11.4" stroke="#f0fdf4" stroke-width="1.8" stroke-linecap="round"/>
    <path d="M14.8 10.6L21.8 7" stroke="#86efac" stroke-width="1.8" stroke-linecap="round"/>
    <path d="M15.4 12.6L22 12.6" stroke="#38bdf8" stroke-width="1.8" stroke-linecap="round"/>
    <path d="M14.6 14.6L21.6 18.2" stroke="#fde047" stroke-width="1.8" stroke-linecap="round"/>
    <polygon points="12,3.4 20.4,18.6 3.6,18.6" fill="#22c55e" opacity="0.88"/>
    <polygon points="12,3.4 15.8,18.6 8.2,18.6" fill="#bbf7d0" opacity="0.68"/>
  </svg>`,

  fusion_tempest_halo: `<svg viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg">
    <path d="M5 10.4A7.6 7.6 0 0 1 17.4 6.2" stroke="#4ade80" stroke-width="2.4" stroke-linecap="round"/>
    <path d="M19 13.6A7.6 7.6 0 0 1 6.6 17.8" stroke="#86efac" stroke-width="2.4" stroke-linecap="round"/>
    <path d="M14.8 4.4L19 5.6L16.2 9" fill="#4ade80"/>
    <path d="M9.2 19.6L5 18.4L7.8 15" fill="#86efac"/>
    <polygon points="12,6.4 13.8,10.2 18,12 13.8,13.8 12,17.6 10.2,13.8 6,12 10.2,10.2" fill="#fbbf24"/>
    <circle cx="12" cy="12" r="1.8" fill="#fef9c3"/>
  </svg>`,

  // ─── utility (시간·유틸 · violet/lavender) ─────────────────────────────
  ring_of_greed: `<svg viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg">
    <rect x="6.2" y="3" width="11.6" height="2.4" rx="1.2" fill="#d8b4fe"/>
    <rect x="6.2" y="18.6" width="11.6" height="2.4" rx="1.2" fill="#d8b4fe"/>
    <path d="M7.6 5.4H16.4C16.4 8.8 14.2 10.8 12.6 12C14.2 13.2 16.4 15.2 16.4 18.6H7.6C7.6 15.2 9.8 13.2 11.4 12C9.8 10.8 7.6 8.8 7.6 5.4Z" fill="#7e22ce"/>
    <path d="M9.4 7.4H14.6C14.2 9.2 13 10.4 12 11.2C11 10.4 9.8 9.2 9.4 7.4Z" fill="#e9d5ff"/>
    <path d="M9.2 18.4C9.8 16.2 10.8 14.8 12 14.4C13.2 14.8 14.2 16.2 14.8 18.4H9.2Z" fill="#c084fc"/>
    <line x1="12" y1="11.4" x2="12" y2="14.6" stroke="#f3e8ff" stroke-width="1.3"/>
  </svg>`,

  sage_tome: `<svg viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg">
    <path d="M3.6 7.4C6.4 3.8 17.6 3.8 20.4 7.4" stroke="#a855f7" stroke-width="1.8" stroke-linecap="round"/>
    <path d="M3.6 16.6C6.4 20.2 17.6 20.2 20.4 16.6" stroke="#a855f7" stroke-width="1.8" stroke-linecap="round"/>
    <ellipse cx="12" cy="12" rx="5.2" ry="7.4" fill="#c084fc" opacity="0.88"/>
    <ellipse cx="10.8" cy="12" rx="2.6" ry="5.6" fill="#e9d5ff" opacity="0.72"/>
    <circle cx="12" cy="12" r="1.5" fill="#faf5ff"/>
  </svg>`,

  mana_siphon_crystal: `<svg viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg">
    <circle cx="12" cy="4" r="2" stroke="#d8b4fe" stroke-width="1.6"/>
    <rect x="10.5" y="5.2" width="3" height="2" rx="0.8" fill="#c084fc"/>
    <circle cx="12" cy="13.8" r="7.4" fill="#9333ea"/>
    <circle cx="12" cy="13.8" r="5.6" fill="#e9d5ff"/>
    <path d="M12 10V13.8L15 15.6" stroke="#6b21a8" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>
    <circle cx="12" cy="13.8" r="1" fill="#a855f7"/>
  </svg>`,

  legendary_war_manual: `<svg viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg">
    <rect x="4.8" y="4.2" width="14.4" height="15.6" rx="1.6" fill="#9333ea"/>
    <rect x="3" y="3.2" width="18" height="2.8" rx="1.4" fill="#d8b4fe"/>
    <rect x="3" y="18" width="18" height="2.8" rx="1.4" fill="#d8b4fe"/>
    <path d="M7.6 10.6L10.6 8.4L13.6 10.6L16.4 8.4" stroke="#f3e8ff" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/>
    <path d="M7.8 14.4H16.2" stroke="#e9d5ff" stroke-width="1.8" stroke-linecap="round"/>
  </svg>`,

  fusion_chronos_crown: `<svg viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg">
    <circle cx="12" cy="12" r="9" stroke="#d8b4fe" stroke-width="2.2" stroke-dasharray="2.6 2.1"/>
    <circle cx="12" cy="12" r="6.4" stroke="#a855f7" stroke-width="2"/>
    <circle cx="12" cy="12" r="4.4" fill="#c084fc"/>
    <path d="M12 8.2V12L14.8 13.6" stroke="#faf5ff" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/>
    <circle cx="12" cy="2.6" r="1.4" fill="#f3e8ff"/>
    <circle cx="12" cy="21.4" r="1.4" fill="#f3e8ff"/>
    <circle cx="2.6" cy="12" r="1.4" fill="#f3e8ff"/>
    <circle cx="21.4" cy="12" r="1.4" fill="#f3e8ff"/>
  </svg>`,

  // ─── dominion (황금·성장 · gold) ────────────────────────────────────────
  repulsion_gauntlet: `<svg viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg">
    <circle cx="12" cy="14.4" r="6.2" stroke="#f59e0b" stroke-width="2.8"/>
    <circle cx="12" cy="7.2" r="4.6" fill="#fbbf24"/>
    <circle cx="12" cy="7.2" r="3" fill="#fde047"/>
    <rect x="11.1" y="5.5" width="1.8" height="3.4" rx="0.6" fill="#b45309"/>
  </svg>`,

  adaptive_carapace: `<svg viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg">
    <path d="M6.2 20.6V8.6C6.2 5.2 8.8 3 12 3C15.2 3 17.8 5.2 17.8 8.6V20.6H6.2Z" fill="#d97706"/>
    <path d="M7.8 20.6V8.9C7.8 6.4 9.7 4.6 12 4.6C14.3 4.6 16.2 6.4 16.2 8.9V20.6H7.8Z" fill="#fbbf24"/>
    <rect x="9.2" y="8.4" width="5.6" height="1.8" rx="0.9" fill="#fef3c7"/>
    <rect x="9.2" y="12.2" width="5.6" height="1.8" rx="0.9" fill="#fef3c7"/>
    <rect x="9.2" y="16" width="4" height="1.8" rx="0.9" fill="#fde047"/>
  </svg>`,

  tyrant_crown: `<svg viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg">
    <rect x="4.8" y="3" width="13.2" height="17.8" rx="1.8" fill="#fef3c7"/>
    <rect x="7.4" y="6.6" width="8" height="1.6" rx="0.8" fill="#d97706"/>
    <rect x="7.4" y="10.2" width="8" height="1.6" rx="0.8" fill="#f59e0b"/>
    <rect x="7.4" y="13.8" width="4.6" height="1.6" rx="0.8" fill="#f59e0b"/>
    <polygon points="14.2,17.8 18.8,17.8 18.2,22 16.5,20.8 14.8,22" fill="#f59e0b"/>
    <circle cx="16.5" cy="16.4" r="3.2" fill="#ef4444"/>
    <circle cx="16.5" cy="16.4" r="1.5" fill="#fbbf24"/>
  </svg>`,

  void_mirror_plate: `<svg viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg">
    <rect x="3.5" y="4" width="17" height="16.2" rx="2.6" fill="#b45309"/>
    <rect x="5.4" y="5.9" width="13.2" height="12.4" rx="1.6" fill="#fbbf24"/>
    <circle cx="12" cy="12.1" r="4.2" fill="#d97706"/>
    <circle cx="12" cy="12.1" r="2.2" fill="#fef08a"/>
    <path d="M12 8V16.2M7.9 12.1H16.1" stroke="#fef3c7" stroke-width="1.3" stroke-linecap="round"/>
    <rect x="6.5" y="20.2" width="3" height="1.6" rx="0.7" fill="#d97706"/>
    <rect x="14.5" y="20.2" width="3" height="1.6" rx="0.7" fill="#d97706"/>
  </svg>`,

  fusion_sovereign_relic: `<svg viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg">
    <path d="M3 16.8L4.8 7.8L8.8 11.4L12 4.6L15.2 11.4L19.2 7.8L21 16.8H3Z" fill="#fbbf24"/>
    <rect x="3.4" y="16.8" width="17.2" height="3.2" rx="1.2" fill="#d97706"/>
    <circle cx="4.8" cy="7.2" r="1.4" fill="#fef08a"/>
    <circle cx="12" cy="4.2" r="1.6" fill="#fef08a"/>
    <circle cx="19.2" cy="7.2" r="1.4" fill="#fef08a"/>
    <polygon points="12,11.6 13.8,14 12,16.4 10.2,14" fill="#38bdf8"/>
    <circle cx="7.6" cy="18.4" r="0.9" fill="#fde047"/>
    <circle cx="12" cy="18.4" r="0.9" fill="#fef9c3"/>
    <circle cx="16.4" cy="18.4" r="0.9" fill="#fde047"/>
  </svg>`,
};

export function renderEquipmentIcon(id: EquipmentId, size = 18): string {
  return `<span class="eq-svg-icon" style="width:${size}px;height:${size}px" aria-hidden="true">${EQUIPMENT_ICON_SVGS[id]}</span>`;
}

/**
 * Custom outline-free layered SVG icons for special consumables (e.g., Tsar Bomba).
 */
export const CONSUMABLE_ICON_SVGS: Partial<Record<string, string>> = {
  tsar_bomba: `<svg viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg">
    <circle cx="12" cy="12" r="10.2" fill="#7f1d1d" opacity="0.32"/>
    <circle cx="12" cy="12" r="7.4" fill="#ea580c" opacity="0.28"/>
    <g transform="rotate(-38 12 12)">
      <path d="M12 2.4C14.7 4.4 16.4 8 16.4 12.2C16.4 14.8 15.6 16.6 14.4 17.6H9.6C8.4 16.6 7.6 14.8 7.6 12.2C7.6 8 9.3 4.4 12 2.4Z" fill="#334155"/>
      <path d="M12 2.4C13.6 4 14.6 7.5 14.6 12.2C14.6 14.7 14 16.4 13.1 17.6H12V2.4Z" fill="#475569"/>
      <path d="M10.1 4.8C10.7 3.7 11.3 2.9 12 2.4C12.7 2.9 13.3 3.7 13.9 4.8H10.1Z" fill="#ef4444"/>
      <rect x="7.8" y="8.6" width="8.4" height="1.9" rx="0.5" fill="#facc15"/>
      <rect x="7.6" y="13.2" width="8.8" height="1.7" rx="0.5" fill="#ef4444"/>
      <circle cx="12" cy="11.8" r="2.0" fill="#fb923c"/>
      <circle cx="12" cy="11.8" r="1.05" fill="#fef9c3"/>
      <path d="M9.6 16.8L6.2 20.6H9.4L10.6 17.6H9.6Z" fill="#1e293b"/>
      <path d="M14.4 16.8L17.8 20.6H14.6L13.4 17.6H14.4Z" fill="#1e293b"/>
      <rect x="9.6" y="17.6" width="4.8" height="1.8" rx="0.6" fill="#64748b"/>
      <rect x="9.2" y="19.6" width="5.6" height="1.4" rx="0.7" fill="#dc2626"/>
    </g>
    <circle cx="18.2" cy="5.6" r="2.2" fill="#fde047"/>
    <circle cx="18.2" cy="5.6" r="1.1" fill="#ffffff"/>
    <circle cx="5.6" cy="18.4" r="1.3" fill="#fb923c" opacity="0.9"/>
  </svg>`,
};

export function renderConsumableIcon(id: string, fallbackEmoji: string, size = 18): string {
  const svg = CONSUMABLE_ICON_SVGS[id];
  if (!svg) return fallbackEmoji;
  return `<span class="eq-svg-icon" style="width:${size}px;height:${size}px;vertical-align:middle" aria-hidden="true">${svg}</span>`;
}
