import { OrbitControls, Grid } from "@react-three/drei";
import VideoTextureModel from "./VideoTextureModel";
import ImageTextureModel from "./ImageTextureModel";
import PropTypes from "prop-types";

const Scene = (props) => {
    const { modelUrls, assets } = props;

    return (
        <>
            {modelUrls &&
                modelUrls.length > 0 &&
                modelUrls.map((modelUrl) => {
                    if (assets.type === "video")
                        return (
                            <VideoTextureModel key={modelUrl} modelUrl={modelUrl} assets={assets} />
                        );
                    else if (assets.type === "image")
                        return (
                            <ImageTextureModel key={modelUrl} modelUrl={modelUrl} assets={assets} />
                        );
                })}
            <OrbitControls />
            <Grid infiniteGrid={true} fadeDistance={50} />
        </>
    );
};

Scene.propTypes = {
    modelUrls: PropTypes.array.isRequired,
    assets: PropTypes.object.isRequired,
};

export default Scene;
