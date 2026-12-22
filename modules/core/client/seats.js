// Sitting down: the server says which place is ours, the movement mode "seat" holds us there. Any step or jump gets up again.

export function createSeats(app) {
  return {
    async sit(prop) {
      if (app.player.mode === 'seat') return;
      const place = await app.props.use(prop.id);
      if (!place || app.travel.busy) return;
      app.player.setMode('seat', { at: [place.x, place.y, place.z], yaw: place.yaw });
      app.audio.play('switch:flip', { volume: 0.25, rate: 0.7 });
    },
  };
}
