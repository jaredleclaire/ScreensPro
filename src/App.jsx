import { useState, useEffect } from "react";
import { useParams } from "react-router-dom";
import { Canvas } from "@react-three/fiber";
import { Spinner } from "react-bootstrap";
import Scene from "./components/scene/Scene";
import Header from "./components/ui/Header";
import Footer from "./components/ui/Footer";
import axios from "axios";
import { FRAMEIO_API_BASE_URL } from "./constants.js";
import "./App.css";

const App = () => {
    const [loading, setLoading] = useState(true);
    const [modelUrls, setModelUrls] = useState([]);
    const [assets, setAssets] = useState({ type: "stream", urls: [] });
    const [sceneName, setSceneName] = useState("");

    const { assetId } = useParams();

    const frame_io_access_token = import.meta.env.VITE_FRAMEIO_ACCESS_TOKEN;

    useEffect(() => {
        async function fetchModels() {
            setLoading(true);
            // fetch model from frame.io?

            setTimeout(() => {
                // ! For now we are manually adding the model
                setModelUrls(["dummies/Z_demo-stage.glb"]);
            }, 1000);

            setLoading(false);
        }

        async function fetchAssets() {
            const url = `${FRAMEIO_API_BASE_URL}/assets/${assetId}`;
            const res = await axios.get(url, {
                headers: {
                    Authorization: `Bearer ${frame_io_access_token}`,
                },
            });

            const { data } = res;

            if (data.asset_type === "stream") {
                const previewAssetLink = data["h264_720"]; //TODO: make this dynamic
                setAssets({ type: "video", urls: [previewAssetLink] });
            } else if (data.asset_type === "image") {
                const previewAssetLink = data.original;
                setAssets({ type: "image", urls: [previewAssetLink] });
            }
        }

        async function fetchSceneName() {
            // fetch scene name from airtable
        }

        fetchModels();
        fetchAssets();
    }, [assetId, frame_io_access_token]);

    return (
        <>
            <Header />
            {loading ? (
                <Spinner animation="border" variant="primary" className="spinner" />
            ) : (
                <Canvas>
                    <Scene modelUrls={modelUrls} assets={assets} />
                </Canvas>
            )}

            <Footer />
        </>
    );
};

export default App;
