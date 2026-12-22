// Amplitudes of the ambient animation (G3 animated layer), in world units of the largest movement of
// any vertex. Chosen to read at the gameplay camera distance (~27 units, pitch 38°) and kept small:
// every amplitude widens the part's occluder box and culling bounds by the same amount.

/** free edge of a flag (tower props, flagpoles, ships' mastheads) */
export const FLAG_FLUTTER = 0.32;
/** free edge of a pennant (small boats) */
export const PENNANT_FLUTTER = 0.18;
/** lower edge of a hanging sign */
export const SIGN_SWAY = 0.16;
/** valance of an awning (stalls, shop fronts) */
export const AWNING_FLUTTER = 0.08;
/** top of a tree (the trunk foot stays put) */
export const TREE_SWAY = 0.07;
/** leech of a set sail (luffing) */
export const SAIL_LUFF = 0.07;
