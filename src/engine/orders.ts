// Instructions for one player, on top of the role he has and the plan the team follows.
export type Order = 'shoot'|'create'|'drive'|'arc'|'post';
export const ORDERS: Record<Order, { label: string; does: { usage?: number; pass?: number; three?: number; drive?: number; post?: number } }> = {
  shoot: { label: 'Look for your shot', does: { usage: 1.3, pass: 0.8 } },
  create: { label: 'Pass first', does: { usage: 0.75, pass: 1.3 } },
  drive: { label: 'Attack the rim', does: { drive: 1.4, three: 0.7 } },
  arc: { label: 'Stay on the arc', does: { three: 1.4, drive: 0.7 } },
  post: { label: 'Work the post', does: { post: 1.7 } },
};
