import { Router } from 'express';
import { AuthenticatedRequest, requireAuth } from '../middleware/auth';
import { isDbConnected } from '../db/connection';
import { env, isBotTokenConfigured } from '../config/env';
import { Ticket } from '../models/Ticket';
import { RoleMenu } from '../models/RoleMenu';
import { Giveaway } from '../models/Giveaway';
import {
  demoGiveaways,
  demoRoleMenus,
  demoTickets,
} from '../services/demoStore';

const router = Router();
router.use(requireAuth);

router.get('/:guildId/tickets', async (req: AuthenticatedRequest, res) => {
  const guildId = String(req.params.guildId);
  if (req.session!.isDemo || !isDbConnected()) {
    res.json({ tickets: demoTickets.filter((t) => t.guildId === guildId) });
    return;
  }

  try {
    const tickets = await Ticket.find({ guildId })
      .sort({ ticketNumber: -1 })
      .limit(100)
      .lean();
    res.json({ tickets });
  } catch (err) {
    console.error('[Community] Tickets error:', err);
    res.status(500).json({ error: 'Failed to load tickets' });
  }
});

router.patch('/:guildId/tickets/:ticketId', async (req: AuthenticatedRequest, res) => {
  const guildId = String(req.params.guildId);
  const ticketId = String(req.params.ticketId);
  const { status, priority } = req.body as { status?: string; priority?: string };

  if (req.session!.isDemo || !isDbConnected()) {
    const t = demoTickets.find(
      (item) => item.guildId === guildId && item._id === ticketId
    );
    if (!t) {
      res.status(404).json({ error: 'Ticket not found' });
      return;
    }
    if (status) t.status = status;
    if (priority) t.priority = priority;
    res.json({ ticket: t });
    return;
  }

  try {
    const update: Record<string, unknown> = {};
    if (status) update.status = status;
    if (priority) update.priority = priority;
    if (status === 'closed') {
      update.closedAt = new Date();
      update.closedBy = req.session!.userId;
    }
    const ticket = await Ticket.findOneAndUpdate(
      { _id: ticketId, guildId },
      { $set: update },
      { new: true }
    ).lean();
    if (!ticket) {
      res.status(404).json({ error: 'Ticket not found' });
      return;
    }
    res.json({ ticket });
  } catch (err) {
    console.error('[Community] Update ticket error:', err);
    res.status(500).json({ error: 'Failed to update ticket' });
  }
});

router.get('/:guildId/role-menus', async (req: AuthenticatedRequest, res) => {
  const guildId = String(req.params.guildId);
  if (req.session!.isDemo || !isDbConnected()) {
    res.json({ roleMenus: demoRoleMenus.filter((m) => m.guildId === guildId) });
    return;
  }

  try {
    const roleMenus = await RoleMenu.find({ guildId }).sort({ createdAt: -1 }).lean();
    res.json({ roleMenus });
  } catch (err) {
    console.error('[Community] Role menus error:', err);
    res.status(500).json({ error: 'Failed to load role menus' });
  }
});

router.get('/:guildId/giveaways', async (req: AuthenticatedRequest, res) => {
  const guildId = String(req.params.guildId);
  if (req.session!.isDemo || !isDbConnected()) {
    res.json({ giveaways: demoGiveaways.filter((g) => g.guildId === guildId) });
    return;
  }

  try {
    const giveaways = await Giveaway.find({ guildId }).sort({ endsAt: -1 }).limit(30).lean();
    res.json({ giveaways });
  } catch (err) {
    console.error('[Community] Giveaways error:', err);
    res.status(500).json({ error: 'Failed to load giveaways' });
  }
});

router.post('/:guildId/tickets/deploy-panel', async (req: AuthenticatedRequest, res) => {
  const { channelId, title, description, color, categories } = req.body as {
    channelId?: string | null;
    title?: string;
    description?: string;
    color?: string;
    categories?: Array<{ name: string; emoji?: string; description?: string }>;
  };

  if (!channelId) {
    res.status(400).json({ error: 'Select a Panel Channel before deploying.' });
    return;
  }

  if (req.session!.isDemo || !isBotTokenConfigured()) {
    res.json({
      ok: true,
      simulated: true,
      message: `Ticket panel simulated for channel ${channelId} (${categories?.length ?? 0} categories).`,
    });
    return;
  }

  try {
    const hexColor = parseInt((color || '#5865F2').replace('#', ''), 16) || 0x5865f2;
    const cats = categories && categories.length > 0
      ? categories
      : [{ name: 'General Support', emoji: '🎫', description: 'Open a support ticket' }];

    const components =
      cats.length <= 5
        ? [
            {
              type: 1,
              components: cats.map((cat, idx) => ({
                type: 2,
                style: idx === 0 ? 1 : 2,
                label: cat.name.slice(0, 80),
                emoji: cat.emoji ? { name: cat.emoji } : undefined,
                custom_id: `ticket_open_${cat.name.toLowerCase().replace(/\s+/g, '_')}`,
              })),
            },
          ]
        : [
            {
              type: 1,
              components: [
                {
                  type: 3,
                  custom_id: 'ticket_category_select',
                  placeholder: 'Select a ticket category...',
                  options: cats.slice(0, 25).map((cat) => ({
                    label: cat.name.slice(0, 100),
                    value: cat.name.slice(0, 100),
                    description: (cat.description || 'Open a ticket').slice(0, 100),
                    emoji: cat.emoji ? { name: cat.emoji } : undefined,
                  })),
                },
              ],
            },
          ];

    const discordRes = await fetch(`https://discord.com/api/v10/channels/${channelId}/messages`, {
      method: 'POST',
      headers: {
        Authorization: `Bot ${env.discordToken}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        embeds: [
          {
            title: title || '🎫 Support Ticket Desk',
            description:
              description ||
              'Need assistance? Choose a category below to open a private ticket with our staff team.',
            color: hexColor,
            footer: { text: 'F.R.I.D.A.Y Ticket System' },
          },
        ],
        components,
      }),
    });

    if (!discordRes.ok) {
      const errText = await discordRes.text();
      res.status(502).json({ error: `Discord API error: ${discordRes.status} ${errText}` });
      return;
    }

    const msg = (await discordRes.json()) as { id: string };
    res.json({ ok: true, simulated: false, messageId: msg.id });
  } catch (err) {
    console.error('[Community] Deploy ticket panel error:', err);
    res.status(500).json({ error: 'Failed to deploy ticket panel' });
  }
});

export default router;
