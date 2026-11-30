export const rgbColor = (name) => {
  switch (name) {
    case "RED":
      return "#ff4d5a";
    case "BLUE":
      return "#4ea1ff";
    case "GREEN":
      return "#3ecf8e";
    default:
      return "#c9b37a";
  }
};

export const isAlarm = (rgb) => rgb === "RED";
