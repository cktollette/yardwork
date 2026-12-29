// Jest stand-in for @rnmapbox/maps (native; it cannot load in Node). Each
// component renders as a host element with its props, so tests can read them.
// Tests that need more (LawnDrawScreen) still declare their own jest.mock.
const React = require('react');

const host = (name) => {
  const C = (props) => React.createElement(name, props, props.children);
  C.displayName = name;
  return C;
};

module.exports = {
  __esModule: true,
  default: {
    setAccessToken: jest.fn(),
    setTelemetryEnabled: jest.fn(),
    StyleURL: { Satellite: 'satellite' },
  },
  MapView: host('MapView'),
  Camera: host('Camera'),
  ShapeSource: host('ShapeSource'),
  FillLayer: host('FillLayer'),
  LineLayer: host('LineLayer'),
  MarkerView: host('MarkerView'),
};
