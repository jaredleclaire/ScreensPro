import { useState } from "react";
import { Navbar } from "react-bootstrap";
import PropTypes from "prop-types";
import "./Header.css";

const Header = (props) => {
    return (
        <header>
            <Navbar bg="dark" variant="dark" expand="lg" className="navbar">
                <Navbar.Brand className="m-auto">
                    Current Scene Name {/* TODO: replace this with Scene name */}
                </Navbar.Brand>
            </Navbar>
        </header>
    );
};

export default Header;
