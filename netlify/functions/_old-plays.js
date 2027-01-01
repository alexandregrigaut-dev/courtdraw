// The plays the library had before December 2026. They are still in the database,
// but no list and no page shows them any more: each id leads to the new play with
// the same idea, or to the library. Coaches' own plays are never in here.
const OLD_PLAYS = {
  tennis_net_approach: 'tennis_approach_volley',
  padel_lob: 'padel_lob_take_net',
  padel_bandeja: 'padel_bandeja',
  padel_serve_pattern: 'padel_serve_net',
  padel_wall_play: 'padel_back_glass',
  pickleball_dink_rally: 'pickleball_dink_rally',
  pickleball_third_shot_drop: 'pickleball_third_shot_drop',
  football_high_press: 'football_high_press',
  football_counter_attack: 'football_counter_3v2',
  football_corner_kick: 'football_corner_near_post',
  basketball_pick_roll: 'basketball_pick_and_roll',
  basketball_motion_offense: 'basketball_pass_and_cut',
  basketball_zone_23: 'basketball_23_zone',
  volleyball_serve_receive: 'volleyball_w_receive',
  volleyball_quick_set: 'volleyball_quick_middle',
  volleyball_blocking: 'volleyball_double_block',
  handball_fast_break: 'handball_fast_break',
  handball_positional_attack: 'handball_pivot_screen',
  handball_6_0_defense: 'handball_60_defence',
  amfootball_zone_coverage: 'amfootball_cover_2',
  tennis_slice_serve_wide: 'tennis_serve_wide',
  tennis_doubles_poach: 'tennis_doubles_poach',
  pickleball_poach_middle: 'pickleball_middle_poach',
  basketball_horns: 'basketball_horns',
  icehockey_breakout: 'icehockey_breakout',
  icehockey_forecheck_212: 'icehockey_212_forecheck',
  icehockey_powerplay_umbrella: 'icehockey_umbrella',
  icehockey_penalty_kill_box: 'icehockey_box_kill',
  hockey_pk_box: 'icehockey_box_kill',
  badminton_doubles_rotating: 'badminton_pair_rotation',
  fieldhockey_penalty_corner: 'fieldhockey_penalty_corner',
  football_corner_near_post: 'football_corner_near_post',
  football_high_press_gk_trigger: 'football_high_press',
  football_counter_attack_wide: 'football_counter_3v2',
  football_overlap_fullback: 'football_overlap_left',
  football_build_gk: 'football_build_up',
  basketball_5out_motion: 'basketball_pass_and_cut',
  basketball_horns_elbow: 'basketball_horns',
  basketball_23_zone: 'basketball_23_zone',
  hockey_212_forecheck: 'icehockey_212_forecheck',
  amfootball_cover2: 'amfootball_cover_2',
  volleyball_rotation_serve_receive: 'volleyball_w_receive',
  handball_pivot_screen: 'handball_pivot_screen',
  handball_6_0_defense_compact: 'handball_60_defence',
  badminton_doubles_rotation: 'badminton_pair_rotation',
  padel_lob_behind_net: 'padel_lob_take_net',
  pickleball_poach: 'pickleball_middle_poach',
  amfootball_screen_pass: 'amfootball_screen_pass',
  amfootball_rb_screen: 'amfootball_screen_pass',
  pickleball_stacking: 'pickleball_stacking',
  basketball_triangle: 'basketball_triangle',
  icehockey_trap: 'icehockey_122_trap',
  hockey_neutral_trap: 'icehockey_122_trap',
  hockey_powerplay_131: 'icehockey_131_power_play',
  fieldhockey_pc_variation: 'fieldhockey_penalty_corner',
  fieldhockey_short_corner_variant: 'fieldhockey_penalty_corner',
  rugby_blitz_defence: 'rugby_line_speed',
  rugby_lineout: 'rugby_lineout_off_top',
  basketball_spain_pr: 'basketball_spain',
  basketball_inbound: 'basketball_baseline_box',
  basketball_blob: 'basketball_baseline_box',
  football_throw_in: 'football_throw_in',
  basketball_fast_break: 'basketball_3_on_2',
  amfootball_shotgun: 'amfootball_curl_flat',
  volleyball_pipe_attack: 'volleyball_pipe',
  volleyball_pipe_attack_backrow: 'volleyball_pipe',
  volleyball_6_2_rotation: 'volleyball_62_rotation',
  tennis_serve_volley: 'tennis_serve_volley',
  tennis_inside_out_forehand: 'tennis_inside_out',
  tennis_inside_out_forehand_open: 'tennis_inside_out',
  padel_chiquita: 'padel_chiquita',
  pickleball_erne: 'pickleball_erne',
  pickleball_erne_wide: 'pickleball_erne',
  tennis_doubles_i_formation: 'tennis_i_formation',
  amfootball_cover3: 'amfootball_cover_3',
  basketball_131_zone: 'basketball_131_zone',
  football_formation_4231: 'football_4231',
  football_formation_433: 'football_433',
  football_433_attack: 'football_433',
  volleyball_slide_attack: 'volleyball_slide',
};
for (const id of `
tennis_baseline_rally tennis_return_of_serve tennis_lob_defense tennis_topspin_rally
padel_net_domination padel_smash_counter pickleball_kitchen_control pickleball_lob_defense
pickleball_transition_zone football_tiki_taka football_free_kick football_low_block
basketball_isolation basketball_box_out
volleyball_libero_rotation volleyball_serve_pattern handball_7m_throw handball_gk_positioning
handball_pivot_play rugby_scrum rugby_maul rugby_line_break rugby_blindside_attack rugby_kick_chase
amfootball_blitz amfootball_hail_mary amfootball_qb_sneak amfootball_redzone
amfootball_kickoff_return tennis_drop_shot_lob padel_vibora
padel_cross_attack padel_rulo pickleball_atp pickleball_speed_up_reset football_pressing_trap
football_wing_overload basketball_zone_attack_131 volleyball_read_blocking
volleyball_float_serve_target handball_3_2_1_defense handball_double_pivot
handball_wing_counterpress handball_free_throw_wall rugby_box_kick rugby_garryowen rugby_drift_defense
rugby_crash_ball_pod amfootball_read_option icehockey_dzone_faceoff
icehockey_cycle_offense icehockey_3on2_rush icehockey_neutral_zone_regroup icehockey_overload_ozone
badminton_net_kill badminton_smash_defense badminton_deceptive_drop badminton_attacking_clear badminton_crosscourt_net
badminton_flick_serve badminton_drive_rally badminton_hairpin_lift badminton_serve_attack_return
fieldhockey_high_press fieldhockey_counterattack fieldhockey_midfield_press
fieldhockey_selfpass_freehit fieldhockey_defensive_structure fieldhockey_possession_triangles fieldhockey_aerial_pass
fieldhockey_circle_entry football_formation_442 football_formation_352
football_formation_532 football_corner_far_post football_free_kick_wall football_through_ball football_press_wide_trap
football_penalty_kick basketball_fast_break_trail basketball_post_entry basketball_zipper
basketball_spread_iso basketball_transition_d basketball_double_screen
hockey_zone_entry_stretch hockey_oz_cycle hockey_breakout_wheel
hockey_faceoff_dz_win hockey_3on1_rush hockey_dzone_pinch rugby_lineout_drive rugby_scrum_8_pick rugby_wide_overlap
rugby_crash_ball rugby_up_under rugby_quick_tap rugby_garryowen_kick_chase amfootball_trips_go
amfootball_43_defense amfootball_fade_route amfootball_option amfootball_power_run
amfootball_prevent tennis_lob_overhead tennis_topspin_moonball
tennis_drop_shot_approach volleyball_serve_ace_cross
volleyball_quick_set_x_play volleyball_libero_coverage volleyball_overpass_attack handball_3_2_1_offense
handball_fast_break_6on5 handball_7m_penalty handball_goalkeeper_outlet badminton_net_tumble
badminton_rear_court_attack badminton_flat_attack fieldhockey_3d_skills_box
fieldhockey_press_midfield fieldhockey_counterpress padel_bandeja_counter padel_4_2_split padel_vibora_side
pickleball_atp_sideline pickleball_speedup
`.trim().split(/\s+/)) OLD_PLAYS[id] = '';

const isOldPlay = id => Object.prototype.hasOwnProperty.call(OLD_PLAYS, id);

module.exports = { OLD_PLAYS, isOldPlay };
