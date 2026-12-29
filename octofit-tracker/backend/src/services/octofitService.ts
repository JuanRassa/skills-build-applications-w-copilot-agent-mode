import mongoose from 'mongoose';
import { Activity, Team, User, Workout } from '../models/index.js';

function httpError(status: number, message: string) {
  return Object.assign(new Error(message), { status });
}

function asObjectId(value: unknown, field: string) {
  if (typeof value !== 'string' || !mongoose.isValidObjectId(value)) {
    throw httpError(400, `Invalid ${field}`);
  }
  return new mongoose.Types.ObjectId(value);
}

export async function listActivities() {
  return Activity.find().lean();
}

export async function createActivity(input: unknown) {
  if (!input || typeof input !== 'object') throw httpError(400, 'Activity data is required');
  const { userId, teamId, type, minutes } = input as Record<string, unknown>;
  if (typeof type !== 'string' || !type.trim()) throw httpError(400, 'Activity type is required');
  if (typeof minutes !== 'number' || !Number.isFinite(minutes) || minutes <= 0) {
    throw httpError(400, 'Minutes must be a positive number');
  }

  const userObjectId = asObjectId(userId, 'userId');
  const teamObjectId = asObjectId(teamId, 'teamId');
  const [user, team] = await Promise.all([
    User.findById(userObjectId).lean(),
    Team.findById(teamObjectId).lean(),
  ]);
  if (!user) throw httpError(404, 'User not found');
  if (!team) throw httpError(404, 'Team not found');

  return Activity.create({
    user: userObjectId,
    team: teamObjectId,
    type: type.trim(),
    minutes,
    points: minutes,
    occurredAt: new Date(),
  });
}

export async function listTeams() {
  return Team.find().lean();
}

export async function createTeam(input: unknown) {
  if (!input || typeof input !== 'object') throw httpError(400, 'Team data is required');
  const { name, mascot, members } = input as Record<string, unknown>;
  if (typeof name !== 'string' || !name.trim()) throw httpError(400, 'Team name is required');
  if (typeof mascot !== 'string' || !mascot.trim()) throw httpError(400, 'Team mascot is required');

  let memberIds: mongoose.Types.ObjectId[] = [];
  if (Array.isArray(members)) {
    memberIds = members.map((member) => asObjectId(member, 'memberId'));
  }
  const team = await Team.create({
    name: name.trim(),
    mascot: mascot.trim(),
    members: memberIds,
  });
  return team;
}

export async function getLeaderboard() {
  const totals = await Activity.aggregate([
    { $group: { _id: '$team', totalPoints: { $sum: '$points' } } },
  ]);
  const teamIds = totals.map((entry) => entry._id).filter(Boolean);
  const teams = await Team.find({ _id: { $in: teamIds } }).lean();
  const teamNames = new Map(teams.map((team) => [team._id.toString(), team.name]));

  return totals
    .map((entry) => ({
      teamName: teamNames.get(entry._id.toString()) ?? 'Unknown team',
      totalPoints: entry.totalPoints,
    }))
    .filter((entry) => entry.teamName !== 'Unknown team')
    .sort((a, b) => b.totalPoints - a.totalPoints || a.teamName.localeCompare(b.teamName))
    .map((entry, index) => ({ ...entry, rank: index + 1 }));
}

export async function suggestWorkouts(userEmail: string) {
  const email = decodeURIComponent(userEmail).trim().toLowerCase();
  const user = await User.findOne({ email }).lean();
  if (!user) throw httpError(404, 'User not found');

  const recentActivities = await Activity.find({ user: user._id }).sort({ occurredAt: -1 }).limit(5).lean();
  const activityFocuses = recentActivities.map((activity) => {
    const type = activity.type.toLowerCase();
    if (type === 'strength' || type.includes('strength')) return 'strength';
    if (type === 'run' || type === 'cycle' || type === 'walk' || type === 'cardio') return 'endurance';
    return String(user.fitnessGoal).toLowerCase();
  });
  const focus = activityFocuses.find((value) => value) ?? String(user.fitnessGoal).toLowerCase();

  const workouts = await Workout.find().lean();
  const matching = workouts.filter((workout) => workout.focus.toLowerCase() === focus);
  const suggestions = (matching.length > 0 ? matching : workouts).slice(0, 3);
  const reason = recentActivities[0]
    ? `Based on your recent ${recentActivities[0].type} activity and ${focus} goal`
    : `Based on your ${focus} fitness goal`;

  return suggestions.map((workout) => ({ ...workout, reason }));
}

export { User };
