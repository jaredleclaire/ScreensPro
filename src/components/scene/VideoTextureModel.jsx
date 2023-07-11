import { useState, useRef } from "react";
import { useFrame } from "@react-three/fiber";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader";
import { DRACOLoader } from "three/examples/jsm/loaders/DRACOLoader";
import { useGLTF, Html, useVideoTexture } from "@react-three/drei";
import { setTextureForScene, setHoveredEffect } from "../../utils/textureUtils";
import { Card } from "react-bootstrap";
import PropTypes from "prop-types";

const VideoTextureModel = (props) => {
    // TODO: go through assets names and pick out the ones for this model
    const { modelUrl, assets } = props;

    const meshRefs = useRef([]);
    const [hoveredIdx, setHoveredIdx] = useState(-1);
    const [show, setShow] = useState(false);
    const [cardPos, setCardPos] = useState([0, 0, 0]);
    const [activeMeshRef, setActiveMeshRef] = useState(null);

    const TEMP_TEXTURE = useVideoTexture(assets.urls[0]);

    const loader = new GLTFLoader();
    const draco = new DRACOLoader();
    draco.setDecoderPath("/draco/");
    loader.setDRACOLoader(draco);
    const { nodes, scene } = useGLTF(modelUrl, draco);

    setTextureForScene(scene, TEMP_TEXTURE);

    useFrame(({ clock, camera }) => {
        setHoveredEffect(meshRefs, hoveredIdx, clock);
    });

    return (
        <>
            <Html position={activeMeshRef?.geometry.boundingSphere.center || [0, 0, 0]}>
                {show && (
                    <Card style={{ width: "20rem" }}>
                        <Card.Body>
                            <Card.Title>{activeMeshRef.name}</Card.Title>
                            <Card.Text></Card.Text>
                        </Card.Body>
                    </Card>
                )}
            </Html>
            {scene.children.map((child, idx) => (
                <mesh
                    key={idx}
                    ref={(el) => {
                        meshRefs.current[idx] = el;
                        if (meshRefs.current[idx]) meshRefs.current[idx].name = child.name;
                    }}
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
                        setActiveMeshRef(meshRefs.current[idx]);
                        setShow(true);
                    }}
                    onPointerMissed={() => {
                        setShow(false);
                    }}
                ></mesh>
            ))}
        </>
    );
};

VideoTextureModel.propTypes = {
    modelUrl: PropTypes.string.isRequired,
    assets: PropTypes.object.isRequired,
};

export default VideoTextureModel;
