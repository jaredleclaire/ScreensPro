import { MeshBasicMaterial, Color } from "three";

const setTextureForScene = (scene, texture) =>
    scene.traverse((child) => {
        if (child.isMesh && texture) {
            child.material = new MeshBasicMaterial();
            child.material.fog = false;
            child.material.map = texture;
            child.material.map.flipY = false;
            child.material.map.channel = 1;
            child.material.map.colorSpace = "srgb";
        }

        return scene;
    });

const setHoveredEffect = (meshRefs, hoveredIdx, clock) => {
    if (hoveredIdx >= 0) {
        const sinWave = Math.sin(clock.elapsedTime * 5) * 0.5 + 1.5;
        meshRefs.current[hoveredIdx].material.color = new Color(sinWave, sinWave, sinWave);
    } else {
        meshRefs.current.forEach((meshRef) => {
            meshRef.material.color = new Color(0xffffff);
        });
    }
};

export { setTextureForScene, setHoveredEffect };
