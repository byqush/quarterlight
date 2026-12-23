// The mirror on the terrace of Overglass. It stands on the mark the city keeps free for it.

export function placeMirrors(k) {
  k.bus.on('room:open', ({ room }) => {
    if (!room.world.system) return;
    for (const mark of room.world.marks.mirror ?? []) room.props.add({ type: 'avatars:mirror', x: mark.x, y: mark.y, z: mark.z, yaw: mark.data?.yaw ?? 0 }, { save: false });
  });
}
