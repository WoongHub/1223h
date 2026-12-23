const paths={
  store:"M4 10v11h16V10M4 3h16l2 6a3 3 0 0 1-5 2 3 3 0 0 1-5 0 3 3 0 0 1-5 0 3 3 0 0 1-5-2L4 3zm5 18v-6h6v6",
  cafe:"M4 5h13v8a6 6 0 0 1-6 6h-1a6 6 0 0 1-6-6z M17 7h2a3 3 0 0 1 0 6h-2 M3 22h16",
  restaurant:"M4 3v6a3 3 0 0 0 6 0V3M7 3v18M19 3q-5 2-5 11h5m0-11v18",
  campus:"M3 9l9-6 9 6H3zm3 3v6m6-6v6m6-6v6M3 21h18",
  search:"M17 10a7 7 0 1 1-14 0 7 7 0 1 1 14 0 M15 15l6 6",
  user:"M16 8a4 4 0 1 1-8 0 4 4 0 1 1 8 0 M4 21v-2a8 6 0 0 1 16 0v2",
  star:"M12 3l2.8 5.8 6.4 1-4.6 4.5 1 6.3L12 17.5l-5.6 3.1 1-6.3-4.6-4.5 6.4-1Z",
  target:"M20 12a8 8 0 1 1-16 0 8 8 0 1 1 16 0 M12 2v4m0 12v4M2 12h4m12 0h4 M14 12a2 2 0 1 1-4 0 2 2 0 1 1 4 0",
  close:"M6 6l12 12M18 6 6 18",add:"M12 4v16M4 12h16",
  bell:"M4 17h16l-2-4V9a6 6 0 1 0-12 0v4z M10 20q2 2 4 0",
  request:"M4 4h16v13h-9l-6 4v-4H4z M10 9a2 2 0 1 1 3 1.7l-1 1 M12 14h.1",
  arrow:"M9 5l7 7-7 7",up:"M5 15l7-7 7 7",
};
export function Icon({name}:{name:keyof typeof paths}){
  return <svg width="21" height="21" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden><path d={paths[name]}/></svg>
}
