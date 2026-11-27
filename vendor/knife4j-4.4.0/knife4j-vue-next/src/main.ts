import { createApp } from "vue";
import {
  Alert,
  Button,
  ConfigProvider,
  Drawer,
  Input,
  Modal,
  Select,
  Tooltip
} from "ant-design-vue";
import "ant-design-vue/dist/reset.css";
import App from "./App.vue";
import "./styles/index.css";

const app = createApp(App);
app.component("AAlert", Alert);
app.component("AButton", Button);
app.component("AConfigProvider", ConfigProvider);
app.component("ADrawer", Drawer);
app.component("AInput", Input);
app.component("AModal", Modal);
app.component("ASelect", Select);
app.component("ATooltip", Tooltip);
app.mount("#app");
