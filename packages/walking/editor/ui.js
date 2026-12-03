// The walking plugin's own editor state (not saved): the paths' map open big (NetworkMap.vue); the walking point the
// next one gets linked to (the • and :link: tools); how the links drawn now go (one way, who along them: null, people);
// the walk being checked (:compass:: from, to, by what) and what was found.
import { reactive } from "vue";
export const ui = reactive({ netMap: false, draftNode: null, linkOneWay: false, linkUse: null, walk: { from: null, to: null, by: "walk" }, walkResult: null, networkResult: null });
