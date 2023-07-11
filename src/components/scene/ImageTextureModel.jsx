import { useState, useRef } from "react";
import { useFrame, useLoader } from "@react-three/fiber";
import { TextureLoader } from "three";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader";
import { DRACOLoader } from "three/examples/jsm/loaders/DRACOLoader";
import { useGLTF, Html } from "@react-three/drei";
import { setTextureForScene, setHoveredEffect } from "../../utils/textureUtils";
import PropTypes from "prop-types";

const ImageTextureModel = (props) => {
    // TODO: go through assets names and pick out the ones for this model
    const { modelUrl, assets } = props;

    const meshRefs = useRef([]);
    const [hoveredIdx, setHoveredIdx] = useState(-1);
    const [active, setActive] = useState(false);
    const [show, setShow] = useState(false);

    const TEMP_TEXTURE = useLoader(TextureLoader, assets.urls[0]);
    const loader = new GLTFLoader();
    const draco = new DRACOLoader();
    draco.setDecoderPath("/draco/");
    loader.setDRACOLoader(draco);
    const { nodes, scene } = useGLTF(modelUrl, draco);

    setTextureForScene(scene, TEMP_TEXTURE);

    useFrame(({ clock }) => {
        setHoveredEffect(meshRefs, hoveredIdx, clock);
    });

    return (
        <>
            <Html></Html>
            {scene.children.map((child, idx) => (
                <mesh
                    key={idx}
                    ref={(el) => (meshRefs.current[idx] = el)}
                    geometry={nodes[child.name].geometry}
                    material={nodes[child.name].material}
                    onPointerOver={(e) => {
                        e.stopPropagation();
                        setHoveredIdx(idx);
                        document.body.style.cursor = "pointer";
                    }}
                    onPointerOut={(e) => {
                        e.stopPropagation();
                        setHoveredIdx(-1);
                        document.body.style.cursor = "default";
                    }}
                    onClick={(e) => {
                        e.stopPropagation();
                        setActive(!active);
                        setShow(true);
                    }}
                    onPointerMissed={() => {
                        setActive(false);
                        setShow(false);
                    }}
                ></mesh>
            ))}
        </>
    );
};

ImageTextureModel.propTypes = {
    modelUrl: PropTypes.string.isRequired,
    assets: PropTypes.object.isRequired,
};

export default ImageTextureModel;
