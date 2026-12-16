"use client";

import { createTheme } from "@mui/material/styles";

export const theme = createTheme({
  cssVariables: {
    cssVarPrefix: "mui",
  },
  palette: {
    mode: "light",
    primary: { main: "#0f5c5c" },
    secondary: { main: "#b45309" },
    background: { default: "#f6f7f8", paper: "#ffffff" },
    error: { main: "#b42318" },
    success: { main: "#067647" },
  },
  shape: { borderRadius: 10 },
  typography: {
    fontFamily: "var(--font-geist-sans), Arial, sans-serif",
    h1: { fontWeight: 700 },
    h2: { fontWeight: 700 },
    h3: { fontWeight: 650 },
    button: { textTransform: "none", fontWeight: 600 },
  },
  components: {
    MuiButton: {
      defaultProps: { disableElevation: true },
    },
    MuiTableCell: {
      styleOverrides: {
        head: { fontWeight: 700, whiteSpace: "nowrap" },
      },
    },
    MuiTextField: {
      defaultProps: { size: "small" },
    },
  },
});
