export interface AvatarItem {
  key: number;
  label: string;
  svg: string;
}

export const avatars: AvatarItem[] = [
  {
    key: 0,
    label: 'Estrela',
    svg: '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 48 48" width="40" height="40"><circle cx="24" cy="24" r="22" fill="#FF5A5F"/><circle cx="24" cy="26" r="14" fill="#FFE0C2"/><path d="M10 22c0-9 6-14 14-14s14 5 14 14c-4-3-8-4-14-4s-10 1-14 4z" fill="#3B2F2F"/><circle cx="19" cy="25" r="2" fill="#2D1E1E"/><circle cx="29" cy="25" r="2" fill="#2D1E1E"/><circle cx="16" cy="29" r="2" fill="#FFA8A8" opacity="0.7"/><circle cx="32" cy="29" r="2" fill="#FFA8A8" opacity="0.7"/><path d="M19 31q5 5 10 0" stroke="#2D1E1E" stroke-width="2" fill="none" stroke-linecap="round"/></svg>',
  },
  {
    key: 1,
    label: 'Óculos',
    svg: '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 48 48" width="40" height="40"><circle cx="24" cy="24" r="22" fill="#3B82F6"/><circle cx="24" cy="26" r="14" fill="#FBD3B6"/><path d="M10 20q14-12 28 0v4q-14-6-28 0z" fill="#1E293B"/><rect x="13" y="22" width="9" height="6" rx="2" fill="#fff" stroke="#0F172A" stroke-width="1.8"/><rect x="26" y="22" width="9" height="6" rx="2" fill="#fff" stroke="#0F172A" stroke-width="1.8"/><line x1="22" y1="25" x2="26" y2="25" stroke="#0F172A" stroke-width="1.8"/><circle cx="17.5" cy="25" r="1.5" fill="#0F172A"/><circle cx="30.5" cy="25" r="1.5" fill="#0F172A"/><path d="M20 33q4 3 8 0" stroke="#7C2D12" stroke-width="2" fill="none" stroke-linecap="round"/></svg>',
  },
  {
    key: 2,
    label: 'Gato',
    svg: '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 48 48" width="40" height="40"><circle cx="24" cy="24" r="22" fill="#8B5CF6"/><polygon points="12,20 14,9 21,16" fill="#FDE68A"/><polygon points="36,20 34,9 27,16" fill="#FDE68A"/><circle cx="24" cy="27" r="13" fill="#FEF3C7"/><circle cx="19" cy="25" r="2" fill="#1F2937"/><circle cx="29" cy="25" r="2" fill="#1F2937"/><polygon points="24,28 22,30 26,30" fill="#F472B6"/><path d="M24 30v2m-3 0q3 2 6 0" stroke="#1F2937" stroke-width="1.5" fill="none" stroke-linecap="round"/></svg>',
  },
  {
    key: 3,
    label: 'Sol',
    svg: '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 48 48" width="40" height="40"><circle cx="24" cy="24" r="22" fill="#F59E0B"/><circle cx="24" cy="26" r="14" fill="#FFE4C4"/><path d="M12 18c2-6 8-9 12-9s10 3 12 9c-4-2-8-3-12-3s-8 1-12 3z" fill="#B45309"/><circle cx="19" cy="26" r="2" fill="#451A03"/><circle cx="29" cy="26" r="2" fill="#451A03"/><path d="M18 32q6 6 12 0" stroke="#451A03" stroke-width="2" fill="none" stroke-linecap="round"/></svg>',
  },
  {
    key: 4,
    label: 'Laço',
    svg: '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 48 48" width="40" height="40"><circle cx="24" cy="24" r="22" fill="#EC4899"/><circle cx="24" cy="27" r="13" fill="#FFE4D6"/><path d="M11 23c0-8 6-13 13-13s13 5 13 13c-3-4-7-6-13-6s-10 2-13 6z" fill="#6D28D9"/><polygon points="24,11 18,7 18,15" fill="#FDE047"/><polygon points="24,11 30,7 30,15" fill="#FDE047"/><circle cx="24" cy="11" r="2.2" fill="#F59E0B"/><circle cx="19" cy="27" r="2" fill="#1F2937"/><circle cx="29" cy="27" r="2" fill="#1F2937"/><path d="M20 33q4 3 8 0" stroke="#BE185D" stroke-width="2" fill="none" stroke-linecap="round"/></svg>',
  },
  {
    key: 5,
    label: 'Coruja',
    svg: '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 48 48" width="40" height="40"><circle cx="24" cy="24" r="22" fill="#7C3AED"/><ellipse cx="24" cy="28" rx="14" ry="13" fill="#DDD6FE"/><circle cx="18" cy="25" r="5" fill="#fff"/><circle cx="30" cy="25" r="5" fill="#fff"/><circle cx="18" cy="25" r="2.2" fill="#1E1B4B"/><circle cx="30" cy="25" r="2.2" fill="#1E1B4B"/><polygon points="24,28 21,32 27,32" fill="#F59E0B"/></svg>',
  },
  {
    key: 6,
    label: 'Boné',
    svg: '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 48 48" width="40" height="40"><circle cx="24" cy="24" r="22" fill="#10B981"/><circle cx="24" cy="27" r="13" fill="#F8D5B8"/><path d="M11 21c0-8 6-12 13-12s13 4 13 12z" fill="#047857"/><rect x="11" y="19" width="29" height="4" rx="2" fill="#065F46"/><circle cx="19" cy="27" r="2" fill="#1F2937"/><circle cx="29" cy="27" r="2" fill="#1F2937"/><path d="M19 33q5 4 10 0" stroke="#1F2937" stroke-width="2" fill="none" stroke-linecap="round"/></svg>',
  },
  {
    key: 7,
    label: 'Sapo',
    svg: '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 48 48" width="40" height="40"><circle cx="24" cy="24" r="22" fill="#059669"/><circle cx="17" cy="18" r="5.5" fill="#A7F3D0"/><circle cx="31" cy="18" r="5.5" fill="#A7F3D0"/><circle cx="17" cy="18" r="2.2" fill="#064E3B"/><circle cx="31" cy="18" r="2.2" fill="#064E3B"/><ellipse cx="24" cy="29" rx="14" ry="11" fill="#6EE7B7"/><path d="M16 30q8 6 16 0" stroke="#064E3B" stroke-width="2" fill="none" stroke-linecap="round"/></svg>',
  },
  {
    key: 8,
    label: 'Robô',
    svg: '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 48 48" width="40" height="40"><circle cx="24" cy="24" r="22" fill="#6366F1"/><line x1="24" y1="8" x2="24" y2="14" stroke="#E0E7FF" stroke-width="2.5"/><circle cx="24" cy="7" r="2.5" fill="#FDE047"/><rect x="11" y="14" width="26" height="22" rx="6" fill="#E0E7FF" stroke="#312E81" stroke-width="1.5"/><circle cx="19" cy="24" r="3" fill="#4F46E5"/><circle cx="29" cy="24" r="3" fill="#4F46E5"/><rect x="17" y="30" width="14" height="3" rx="1.5" fill="#312E81"/></svg>',
  },
  {
    key: 9,
    label: 'Astronauta',
    svg: '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 48 48" width="40" height="40"><circle cx="24" cy="24" r="22" fill="#4F46E5"/><circle cx="24" cy="25" r="15" fill="#F8FAFC" stroke="#CBD5E1" stroke-width="2"/><rect x="13" y="18" width="22" height="14" rx="7" fill="#0F172A"/><circle cx="19" cy="24" r="2" fill="#38BDF8"/><circle cx="29" cy="24" r="2" fill="#38BDF8"/><path d="M20 28q4 2.5 8 0" stroke="#38BDF8" stroke-width="1.6" fill="none" stroke-linecap="round"/></svg>',
  },
  {
    key: 10,
    label: 'Urso',
    svg: '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 48 48" width="40" height="40"><circle cx="24" cy="24" r="22" fill="#D97706"/><circle cx="14" cy="15" r="5" fill="#92400E"/><circle cx="34" cy="15" r="5" fill="#92400E"/><circle cx="24" cy="26" r="13" fill="#B45309"/><ellipse cx="24" cy="30" rx="6" ry="4.5" fill="#FDE68A"/><circle cx="19" cy="24" r="2" fill="#1C1917"/><circle cx="29" cy="24" r="2" fill="#1C1917"/><circle cx="24" cy="28.5" r="1.8" fill="#1C1917"/></svg>',
  },
  {
    key: 11,
    label: 'Coração',
    svg: '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 48 48" width="40" height="40"><circle cx="24" cy="24" r="22" fill="#F43F5E"/><circle cx="24" cy="26" r="14" fill="#FFE4E6"/><path d="M10 22c2-9 9-13 14-13s12 4 14 13c-3-4-8-6-14-6s-11 2-14 6z" fill="#881337"/><circle cx="19" cy="26" r="2" fill="#4C0519"/><circle cx="29" cy="26" r="2" fill="#4C0519"/><path d="M20 32q4 4 8 0" stroke="#E11D48" stroke-width="2" fill="none" stroke-linecap="round"/></svg>',
  },
  {
    key: 12,
    label: 'Pirata',
    svg: '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 48 48" width="40" height="40"><circle cx="24" cy="24" r="22" fill="#0D9488"/><circle cx="24" cy="26" r="13.5" fill="#F5D0B5"/><path d="M10 20c0-7 6-11 14-11s14 4 14 11z" fill="#111827"/><line x1="12" y1="22" x2="36" y2="26" stroke="#111827" stroke-width="1.8"/><circle cx="19" cy="25" r="3.2" fill="#111827"/><circle cx="29" cy="26" r="2" fill="#1F2937"/><path d="M20 33q4 2.5 8 0" stroke="#7C2D12" stroke-width="2" fill="none" stroke-linecap="round"/></svg>',
  },
  {
    key: 13,
    label: 'Tubarão',
    svg: '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 48 48" width="40" height="40"><circle cx="24" cy="24" r="22" fill="#06B6D4"/><circle cx="24" cy="26" r="14" fill="#E0F2FE"/><path d="M10 22c2-9 9-13 14-13s12 4 14 13z" fill="#0284C7"/><circle cx="19" cy="25" r="2" fill="#0C4A6E"/><circle cx="29" cy="25" r="2" fill="#0C4A6E"/><path d="M18 31q6 5 12 0" stroke="#0C4A6E" stroke-width="2" fill="none" stroke-linecap="round"/></svg>',
  },
  {
    key: 14,
    label: 'Folha',
    svg: '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 48 48" width="40" height="40"><circle cx="24" cy="24" r="22" fill="#65A30D"/><path d="M24 10c8 2 10 9 6 12-4-2-6-6-6-12z" fill="#D9F99D"/><circle cx="24" cy="28" r="13" fill="#ECFCCB"/><circle cx="19" cy="27" r="2" fill="#365314"/><circle cx="29" cy="27" r="2" fill="#365314"/><path d="M19 33q5 3.5 10 0" stroke="#365314" stroke-width="2" fill="none" stroke-linecap="round"/></svg>',
  },
  {
    key: 15,
    label: 'Festa',
    svg: '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 48 48" width="40" height="40"><circle cx="24" cy="24" r="22" fill="#EA580C"/><circle cx="24" cy="28" r="12.5" fill="#FFEDD5"/><polygon points="24,6 15,20 33,20" fill="#FDE047"/><circle cx="24" cy="6" r="2.5" fill="#C8262F"/><circle cx="19" cy="27" r="2" fill="#431407"/><circle cx="29" cy="27" r="2" fill="#431407"/><path d="M19 33q5 4 10 0" stroke="#431407" stroke-width="2" fill="none" stroke-linecap="round"/></svg>',
  },
];
