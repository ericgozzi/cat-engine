// 🐸 Frog: the animal (head, ears, tail). How to edit: engine/content/wardrobe/README.md
export default {
  id: "frog", emoji: "🐸", label: "Frog", furs: ["#6FB35A", "#9CCB5A", "#3E8E7E"],
  skull: [1.15, 0.82, 0.95], // how the round skull is stretched (x, y, z)
  head({ head, fur, out }, kit) {
    const { THREE, PI, INK, mat, ball } = kit;
    for (const s of [-1, 1]) {
      ball(head, 0.062, fur, s * 0.08, 0.25, 0.05);                 // eye bumps
      ball(head, 0.028, "#F08DB0", s * 0.115, 0.095, 0.115, 1, 0.7, 0.3, { shadow: false }); // cheeks
    }
    const smile = new THREE.Mesh(new THREE.TorusGeometry(0.075, 0.007, 6, 18, PI), mat(INK));
    smile.rotation.z = PI;
    smile.position.set(0, 0.115, 0.13);
    head.add(smile);
    out.earMotion = "none";
    out.eyes = [0.08, 0.265, 0.125];
    out.hatY = 0.27;
  },
};
