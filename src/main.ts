import { mount } from "svelte";
import App from "./App.svelte";
import "./style.css";
import "./bento.css";
import "./library.css";
import "./navigation.css";
mount(App, { target: document.getElementById("app")! });
