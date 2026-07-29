import { loadConfigCommandList } from '../src/modules/olts/polling/ssh-olt-client';

describe('loadConfigCommandList', () => {
  it('loads the bundled show-command list and preserves unique commands', () => {
    const commands = loadConfigCommandList();

    expect(commands.length).toBeGreaterThan(100);
    expect(commands[0]).toMatch(/^show\s+/i);
    expect(commands).toContain('show onu info');
    expect(new Set(commands).size).toBe(commands.length);
  });
});
