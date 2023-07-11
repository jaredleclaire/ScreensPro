import "./Footer.css";

const Footer = () => {
    const currentYear = new Date().getFullYear();

    return (
        <footer>
            <p>Screens Pro Viewer &copy; {currentYear}</p>
        </footer>
    );
};

export default Footer;
