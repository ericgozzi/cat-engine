<script setup>
// A card's picture in the browser: drawn (thumbs.js) when it comes into view, its badge until then (or if it can't be
// drawn).
import { ref, onMounted, onBeforeUnmount, watch } from "vue";
const props = defineProps({ of: { type: Object, default: null }, kind: { type: String, default: "" }, load: { type: Function, required: true }, stamp: { type: String, default: "" } });
const url = ref(null), el = ref(null);
let seen = false, io = null;
const get = async () => { const u = await props.load().catch(() => null); if (u) url.value = u; };
onMounted(() => {
  io = new IntersectionObserver((es) => { if (es.some((e) => e.isIntersecting) && !seen) { seen = true; io.disconnect(); get(); } }, { rootMargin: "200px" });
  io.observe(el.value);
});
// (changed: drawn again)
watch(() => props.stamp, () => { if (seen) get(); });
onBeforeUnmount(() => io?.disconnect());
</script>

<template>
  <span ref="el" class="thumb">
    <img v-if="url" :src="url" alt="">
    <Badge v-else :of="of" :kind="kind" :size="34" class="em" />
  </span>
</template>

<style scoped>
.thumb { display: grid; place-items: center; aspect-ratio: 4 / 3; width: 100%; background: #FBF6EA; overflow: hidden; }
.thumb img { width: 100%; height: 100%; object-fit: cover; display: block; }
.em { font-size: 34px; opacity: .8; }
</style>
