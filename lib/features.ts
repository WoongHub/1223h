// 시연에서 제외할 기능은 false로 설정한다. 서버 권한 검사는 별도로 유지한다.
export const features = {
  photos: false, masking: true, verification: true, renewal: true,
  requests: true, favorites: true, timeline: true, duration: false,
  watch: true, conflicts: true, aliases: true, clusters: true,
  demand: true, briefing: false, withdraw: true, floors: true, nearby: true,
};
