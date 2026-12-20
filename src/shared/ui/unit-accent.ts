import type { Accent } from '@/content/schemas';

export interface AccentStyle {
  ink: string;
  tint: string;
  spineClass: string;
  badgeClass: string;
  textClass: string;
}

export const ACCENT_STYLES: Readonly<Record<Accent, AccentStyle>> = {
  sage: {
    ink: '#3A6351',
    tint: '#EDF3F0',
    spineClass: 'bg-[#3A6351]',
    badgeClass: 'bg-[#EDF3F0] text-[#3A6351] border-[#3A6351]',
    textClass: 'text-[#3A6351]',
  },
  cobalt: {
    ink: '#3A5A8C',
    tint: '#ECF0F6',
    spineClass: 'bg-[#3A5A8C]',
    badgeClass: 'bg-[#ECF0F6] text-[#3A5A8C] border-[#3A5A8C]',
    textClass: 'text-[#3A5A8C]',
  },
  plum: {
    ink: '#6D4C7D',
    tint: '#F2EDF5',
    spineClass: 'bg-[#6D4C7D]',
    badgeClass: 'bg-[#F2EDF5] text-[#6D4C7D] border-[#6D4C7D]',
    textClass: 'text-[#6D4C7D]',
  },
  coral: {
    ink: '#B85A3A',
    tint: '#F8EFEA',
    spineClass: 'bg-[#B85A3A]',
    badgeClass: 'bg-[#F8EFEA] text-[#B85A3A] border-[#B85A3A]',
    textClass: 'text-[#B85A3A]',
  },
  marigold: {
    ink: '#B88424',
    tint: '#F8F2E3',
    spineClass: 'bg-[#B88424]',
    badgeClass: 'bg-[#F8F2E3] text-[#7A5616] border-[#B88424]',
    textClass: 'text-[#7A5616]',
  },
};
