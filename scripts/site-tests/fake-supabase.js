// Stand-in for supabase-js with a small in-memory "database". Scenario comes from window.__scn.
(function(){
  const scn = Object.assign({ session:true, profile:{}, consents:'current', emailTaken:'taken@example.com' }, window.__scn||{});
  const base = {id:'u1',email:'rina@example.com',player_code:null,legal_name:null,display_name:null,date_of_birth:null,gender:null,phone:null,sports:[],positions:{},language:'en',avatar_version:0,playing_level:null,deletion_requested_at:null,dob_changes:0,code_changes:0,lvl_answered_at:'2026-11-30T00:00:00Z',lvl_bksp:'never',played_before:false,photo_ok:false};
  let profile = scn.profile===null ? null : Object.assign({}, base, scn.profile);
  let consents = scn.consents==='current' ? [['terms','1.3'],['privacy','1.6'],['dob_declaration','1.2']].map(([k,v])=>({doc_key:k,doc_version:v,choice:'accepted'})) : (scn.consents||[]);
  const log = window.__log = [];
  const HS=[{key:'vb-s3',sport:'volleyball',number:3,name:'Obsidian Volleyball Super Cup',starts_on:'2026-04-03',ends_on:'2026-04-04',venue:'National Volleyball Stadium'},
            {key:'fs-s1',sport:'futsal',number:1,name:'Obsidian Futsal Cup',starts_on:'2026-06-23',ends_on:'2026-06-23',venue:'JAFF Arena'}];
  const HT=[{season_key:'vb-s3',category:'Girls, open age',name:'Pythons',result:'champion'},{season_key:'vb-s3',category:'Girls, open age',name:'Ravens',result:null},
            {season_key:'vb-s3',category:'Boys, open age',name:'Zenith',result:'runner_up'},{season_key:'fs-s1',category:'Girls, futsal',name:'Thaelor',result:'champion'}];
  const HA=[{season_key:'vb-s3',category:'Girls, open age',award:'mvp',winner_name:'X'},{season_key:'vb-s3',category:'Girls, open age',award:'setter',winner_name:'Y'}];
  let hist=(scn.history||[]).slice(), awards=(scn.awards||[]).slice();
  const user={id:'u1',email:'rina@example.com',app_metadata:{providers:['email']}};
  let cb=()=>{}; let session = scn.session ? {user} : null;
  function builder(table){
    const st={op:'select',payload:null};
    const run=async()=>{ log.push(table+':'+st.op);
      if (window.__fail && window.__fail.test(table+':'+st.op)) return {data:null,error:{message:'boom'}};
      if(table==='profiles' && scn.admin && st.op==='select' && st.eq && st.eq.id) return {data:(scn.players||[]).concat(scn.photoQueue&&scn.photoQueue.map(x=>Object.assign({id:x.player_id},x))||[]).find(x=>x.id===st.eq.id)||null,error:null};
      if(table==='profiles' && scn.admin && st.op==='select') return {data:(scn.players||[]).slice(),error:null};
      if(table==='profiles'){ if(st.op==='update'){ Object.assign(profile, st.payload); } return {data: profile?Object.assign({},profile):null, error:null}; }
      if(table==='my_consents') return {data:consents.slice(),error:null};
      if(table==='consent_records'){ if(st.op==='insert'){ [].concat(st.payload).forEach(r=>{(window.__agreed=window.__agreed||[]).push(r.doc_key+' '+r.doc_version);consents=consents.filter(c=>c.doc_key!==r.doc_key).concat([r])}); } return {data:null,error:null}; }
      if(table==='site_settings') return {data:{on_off:!!scn.liveCard},error:null};
      if(table==='history_seasons') return {data:HS,error:null};
      if(table==='history_teams') return {data:HT,error:null};
      if(table==='history_awards') return {data:HA,error:null};
      const mine=r=>!r.player_id||!st.eq||st.eq.player_id===undefined||r.player_id===st.eq.player_id;  // without a player filter an organiser sees everyone's rows
      if(table==='player_history') return {data:hist.filter(mine),error:null};
      if(table==='player_awards') return {data:awards.filter(mine),error:null};
      if(table==='events'||table==='event_categories'){ if(st.op!=='select') (window.__ev=window.__ev||[]).push([table,st.op,st.payload]); return {data:st.op==='select'?(scn.events||[]).slice():null,error:null}; }
      if(table==='teams') return {data:scn.teamRows||[],error:null};
      if(table==='team_payments') return {data:scn.payRows||[],error:null};
      if(table==='parent_notices') return window.__parentRow ? {data:await window.__parentRow(),error:null} : {data:null,error:{message:'no such table'}};
      if(table==='id_submissions' && scn.admin && st.eq && st.eq.player_id){ const q=(window.__sql?(await window.__sql('admin_id_queue',{})).data||[]:scn.idQueue||[]).find(x=>x.player_id===st.eq.player_id); return {data:q?{submitted_at:window.__resent||q.submitted_at}:null,error:null}; }
      if(table==='team_members') return {data:scn.memberRows||[],error:null};
      if(table==='id_submissions') return {data:scn.idSub||null,error:null};
      if(table==='player_stories'){ if(st.op==='delete') scn.stories=(scn.stories||[]).filter(x=>x.id!==(st.eq||{}).id); return {data:st.op==='select'?(scn.stories||[]).slice():null,error:null}; }
      return {data:[],error:null}; };
    const p=new Proxy(function(){}, { get(_,k){ if(k==='then') return (res,rej)=>run().then(res,rej);
      if(k==='update'||k==='insert'||k==='upsert') return (payload)=>{st.op=k==='upsert'?'update':k;st.payload=payload;return p};
      if(k==='delete') return ()=>{st.op='delete';return p};
      if(k==='eq') return (c,v)=>{(st.eq=st.eq||{})[c]=v;return p};
      return ()=>p; }, apply(){return p} });
    return p;
  }
  window.supabase={ createClient(){ return {
    auth:{ onAuthStateChange(f){cb=f; setTimeout(()=>f('INITIAL_SESSION',session),0); return {data:{subscription:{unsubscribe(){}}}};},
      signOut: async()=>{ session=null; setTimeout(()=>cb('SIGNED_OUT',null),0); return {error:null}; },
      getSession: async()=>({data:{session}}), getUser: async()=>({data:{user:session?user:null}}),
      signUp: async({email})=>{ log.push('signUp'); if(email===scn.emailTaken) return {data:{user:{identities:[]},session:null},error:null}; return {data:{user:{identities:[{}]},session:null},error:null}; },
      signInWithPassword: async({password})=>{ log.push('signIn'); if(password==='wrongpass1') return {data:{},error:{message:'Invalid login credentials'}}; session={user}; setTimeout(()=>cb('SIGNED_IN',session),0); return {data:{session},error:null}; },
      signInWithOAuth: async()=>{ log.push('oauth'); return {error:null}; },
      resetPasswordForEmail: async()=>{ log.push('reset'); await new Promise(r=>setTimeout(r,60)); return {error:null}; },
      updateUser: async()=>{ if(scn.twoStep&&!scn.coded) return {error:{message:'AAL2 session is required to update email or password when MFA is enabled.'}}; log.push('newPassword'); return {error:null}; }, setSession: async()=>({error:null}),
      mfa:{ getAuthenticatorAssuranceLevel: async()=>({data:{currentLevel: scn.admin||scn.coded?'aal2':'aal1'}}), listFactors: async()=>({data:scn.twoStep?{all:[{id:'f1',status:'verified'}],totp:[{id:'f1',status:'verified'}]}:{all:[],totp:[]}}),
        challengeAndVerify: async({code})=>{ if(code!=='123456') return {error:{message:'Invalid TOTP code entered'}}; scn.coded=true; return {error:null}; } } },
    from: builder,
    rpc: async(n,args)=>{ log.push('rpc:'+n);
      if(n==='team_ids_missing') return window.__scn.noId ? {data:window.__scn.noId.map(x=>({player_id:x})),error:null} : {data:null,error:{message:'not there yet'}};
      if(window.__sql && /parent|send_id|check_id|id_queue/.test(n)) return window.__sql(n,args||{});   // parent-checks.js runs the real SQL
      if(n==='request_account_deletion') return window.__delErr?{data:null,error:{message:window.__delErr}}:{data:'2026-11-27T10:00:00Z',error:null};
      if(n==='cancel_account_deletion'){ if(profile) profile.deletion_requested_at=null; return {data:true,error:null}; }
      if(n==='player_code_status') return {data: /999$/.test(args.p_code)?'taken':'ok', error:null};
      if(n==='suggest_player_codes') return {data:['OC-RA101','OC-RA202','OC-RA303'],error:null};
      if(n==='choose_player_code'){ profile.player_code=args.p_code; profile.code_changes=(profile.code_changes||0)+1; return {data:args.p_code,error:null}; }
      if(n==='my_card') return {data:null,error:null};
      if(n==='my_teams') return {data:(scn.teams||[]),error:null};
      if(n==='open_categories') return {data:(scn.openCats||[]),error:null};
      if(n==='team_roster') return {data:(scn.roster||[]),error:null};
      if(n==='public_team_lists') return {data:scn.lists||[],error:null};
      if(n==='team_by_code') return {data:scn.joinTeam?[scn.joinTeam]:[],error:null};
      if(n==='start_team'||n==='submit_payment'||n==='request_join'||n==='captain_decide'||n==='captain_remove'||n==='captain_set_vice'||n==='captain_set_coach'||n==='withdraw_team'&&!scn.admin||n==='leave_team'){ (window.__team=window.__team||[]).push([n,args]); return scn.teamErr?{data:null,error:{message:scn.teamErr}}:{data:'x',error:null}; }
      if(n==='my_team_terms') return {data:scn.terms||[],error:null};
      if(n==='admin_team_terms') return {data:scn.evTerms||[],error:null};
      if(n==='admin_payment_queue') return {data:scn.payQueue||[],error:null};
      if(n==='admin_event_teams') return {data:scn.evTeams||[],error:null};
      if(n==='admin_decide_payment'||n==='confirm_ready_teams'||n==='release_unpaid_teams'||n==='admin_set_team_deadline'||n==='admin_restore_team'||n==='withdraw_team'){ (window.__admin=window.__admin||[]).push([n,args]); if(n==='admin_decide_payment') scn.payQueue=(scn.payQueue||[]).filter(x=>x.payment_id!==args.p_payment); return {data:n==='admin_decide_payment'?null:1,error:null}; }
      if(n==='is_admin_email'||n==='is_admin') return {data:!!scn.admin,error:null};
      if(n==='admin_id_queue') return {data:scn.idQueue||[],error:null};
      if(n==='admin_photo_queue') return {data:scn.photoQueue||[],error:null};
      if(n==='admin_claim_queue') return {data:scn.claimQueue||[],error:null};
      if(n==='admin_player_teams') return {data:[],error:null};
      if(n==='admin_ask_new_photo'){ (window.__admin=window.__admin||[]).push([n,args]); scn.photoQueue=(scn.photoQueue||[]).filter(x=>x.player_id!==args.p_player); return {data:null,error:null}; }
      if(n==='admin_id_seen'){ (window.__admin=window.__admin||[]).push([n,args]); const y=(scn.players||[]).find(x=>x.id===args.p_player); if(y){ y.id_seen_at='2026-12-28'; y.legal_name=args.p_legal_name; if(!scn.seenParent) y.verified_at='2026-12-28'; } return {data:scn.seenParent?'parent':'verified',error:null}; }
      if(/^admin_(check_id|reject_id|approve_photo|decide_claim|ban|unlock_level_answers|set_level|set_verified)$/.test(n)){ (window.__admin=window.__admin||[]).push([n,args]); if(n==='admin_check_id'){ scn.idQueue=[]; } if(n==='admin_decide_claim'){ scn.claimQueue=(scn.claimQueue||[]).filter(c=>c.id!==args.p_id); } return {data:null,error:null}; }
      if(n==='my_level') return {data: profile&&profile.lvl_answered_at ? (scn.level||'amateur') : null, error:null};
      if(n==='answer_level_questions'){ window.__lvArgs=args; profile.lvl_answered_at=new Date().toISOString(); profile.lvl_bksp=args.p_bksp; const l=args.p_national||args.p_service?'not_allowed':(args.p_district||['second','first','premier'].includes(args.p_league)||args.p_abroad||args.p_bksp!=='never'?'district':'amateur'); scn.level=l; return {data:l,error:null}; }
      if(n==='set_played_before'){ profile.played_before=args.p_played; return {data:null,error:null}; }
      if(n==='claim_season'){ const id='h'+(hist.length+1); hist=hist.filter(h=>!(h.season_key===args.p_season&&h.category===args.p_category)); hist.push({id,season_key:args.p_season,category:args.p_category,team_name:args.p_team,status:'waiting'}); profile.played_before=true; return {data:id,error:null}; }
      if(n==='claim_award'){ const id='a'+(awards.length+1); awards.push({id,season_key:args.p_season,category:args.p_category,award:args.p_award,status:'waiting'}); return {data:id,error:null}; }
      if(n==='withdraw_claim'){ hist=hist.filter(h=>h.id!==args.p_id); awards=awards.filter(a=>a.id!==args.p_id); return {data:null,error:null}; }
      if(n==='send_id_for_check'){ scn.idSub={id_type:args.p_type,submitted_at:new Date().toISOString()}; window.__idArgs=args; return {data:null,error:null}; }
      if(n==='request_photo_change'){ profile.photo_ok=false; return {data:null,error:null}; }
      return {data:null,error:null}; },
    storage:{ from(){ return { download: async()=>({data:null,error:{message:'none'}}), upload: async()=>({error:null}), remove: async(f)=>{ (window.__removed=window.__removed||[]).push(f); return {error:window.__removeFails?{message:'Failed to fetch'}:null}; }, createSignedUrl: async()=>({data:null,error:null}) }; } },
    channel(){ return builder('x'); }, removeChannel(){},
  }; }};
})();
