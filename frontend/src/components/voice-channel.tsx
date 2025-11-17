"use client";

import { Mic, MicOff, Video, VideoOff, Monitor, MonitorOff, PhoneOff, Volume2, VolumeX, Users } from "lucide-react";
import { useState, useEffect, useRef } from "react";
import { useAuth } from "@/contexts/auth-context";
import { api } from "@/lib/api";
import { Button } from "@/components/ui/button";
import { toast } from "sonner";

interface VoiceChannelProps {
  serverId?: string;
  channelId: string;
  channelName: string;
  channelType: "voice";
}

interface Participant {
  user_id: string;
  username: string;
  audio_enabled: boolean;
  video_enabled: boolean;
  screen_sharing: boolean;
  avatar_url?: string;
}

interface PeerConnection {
  connection: RTCPeerConnection;
  remoteStream: MediaStream;
}

export function VoiceChannel({ serverId, channelId, channelName, channelType }: VoiceChannelProps) {
  const { user } = useAuth();
  const [joined, setJoined] = useState(false);
  const [audioEnabled, setAudioEnabled] = useState(true);
  const [videoEnabled, setVideoEnabled] = useState(false);
  const [screenSharing, setScreenSharing] = useState(false);
  const [participants, setParticipants] = useState<Participant[]>([]);
  const [localStream, setLocalStream] = useState<MediaStream | null>(null);
  const [screenStream, setScreenStream] = useState<MediaStream | null>(null);
  const [peerConnections, setPeerConnections] = useState<Map<string, PeerConnection>>(new Map());
  const [speakingUsers, setSpeakingUsers] = useState<Set<string>>(new Set());
  const [focusedScreenShare, setFocusedScreenShare] = useState<string | null>(null);
  
  const localVideoRef = useRef<HTMLVideoElement>(null);
  const screenVideoRef = useRef<HTMLVideoElement>(null);
  const signalingSocket = useRef<WebSocket | null>(null);
  const remoteVideosRef = useRef<Map<string, HTMLVideoElement>>(new Map());
  const audioContextRef = useRef<AudioContext | null>(null);
  const audioAnalyzersRef = useRef<Map<string, AnalyserNode>>(new Map());

  // ICE servers configuration (Self-hosted STUN/TURN)
  // For local network only: set NEXT_PUBLIC_USE_LOCAL_RTC=true in .env
  // For self-hosted TURN server: set NEXT_PUBLIC_TURN_SERVER in .env
  const getIceServers = () => {
    const useLocalOnly = process.env.NEXT_PUBLIC_USE_LOCAL_RTC === 'true';
    const turnServer = process.env.NEXT_PUBLIC_TURN_SERVER || 'localhost:3478';
    const turnUsername = process.env.NEXT_PUBLIC_TURN_USERNAME || 'discord';
    const turnPassword = process.env.NEXT_PUBLIC_TURN_PASSWORD || 'discordrtc123';

    if (useLocalOnly) {
      // Local network only - no external servers
      return {
        iceServers: [],
        iceTransportPolicy: 'all' as RTCIceTransportPolicy,
        iceCandidatePoolSize: 10
      };
    }

    // Self-hosted STUN/TURN server
    return {
      iceServers: [
        {
          urls: `stun:${turnServer}`
        },
        {
          urls: `turn:${turnServer}`,
          username: turnUsername,
          credential: turnPassword
        }
      ],
      iceTransportPolicy: 'all' as RTCIceTransportPolicy,
      iceCandidatePoolSize: 10
    };
  };

  const iceServers = getIceServers();

  // Handle screen stream display
  useEffect(() => {
    if (screenVideoRef.current && screenStream) {
      console.log("🖥️ Setting screen stream via useEffect:", {
        tracks: screenStream.getTracks().map(t => ({ kind: t.kind, enabled: t.enabled, readyState: t.readyState }))
      });
      screenVideoRef.current.srcObject = screenStream;
      screenVideoRef.current.play().catch(err => console.error("❌ Failed to play screen video:", err));
    }
  }, [screenStream]);

  // Handle local video stream display
  useEffect(() => {
    if (localVideoRef.current && localStream) {
      localVideoRef.current.srcObject = localStream;
    }
  }, [localStream]);

  useEffect(() => {
    return () => {
      // Cleanup on unmount
      if (joined) {
        handleLeave();
      }
    };
  }, []);

  const handleJoin = async () => {
    try {
      // Get user media (audio only by default, video can be enabled later)
      const constraints = {
        audio: {
          echoCancellation: true,
          noiseSuppression: true,
          autoGainControl: true
        },
        video: false
      };

      const stream = await navigator.mediaDevices.getUserMedia(constraints);
      console.log("✅ Got local media stream:", {
        audioTracks: stream.getAudioTracks().length,
        videoTracks: stream.getVideoTracks().length,
        audioEnabled: stream.getAudioTracks()[0]?.enabled
      });
      setLocalStream(stream);

      // Set up audio analysis for local stream
      if (user?.id) {
        setupAudioAnalysis(user.id, stream);
      }

      // Join the voice channel via API
      const response = await api.joinVoiceChannel(channelId) as { success: boolean; channel_id: string; participants: Record<string, any> };
      setParticipants(Object.values(response.participants));

      // Connect to signaling server
      connectToSignalingServer();

      setJoined(true);
      toast.success(`Joined ${channelName}`);

      // Create peer connections for existing participants
      const existingParticipants = Object.keys(response.participants).filter(id => id !== user?.id);
      for (const participantId of existingParticipants) {
        await createPeerConnection(participantId, true);
      }
    } catch (error) {
      console.error("Failed to join voice channel:", error);
      toast.error("Failed to join voice channel. Please check your microphone permissions.");
    }
  };

  const handleLeave = async () => {
    try {
      // Stop all tracks
      localStream?.getTracks().forEach(track => track.stop());
      screenStream?.getTracks().forEach(track => track.stop());

      // Close all peer connections
      peerConnections.forEach((peer) => {
        peer.connection.close();
      });
      setPeerConnections(new Map());

      // Close signaling socket
      signalingSocket.current?.close();
      signalingSocket.current = null;

      // Leave the voice channel via API
      await api.leaveVoiceChannel(channelId);

      setJoined(false);
      setLocalStream(null);
      setScreenStream(null);
      setParticipants([]);
      toast.info(`Left ${channelName}`);
    } catch (error) {
      console.error("Failed to leave voice channel:", error);
    }
  };

  const toggleAudio = async () => {
    if (localStream) {
      const audioTrack = localStream.getAudioTracks()[0];
      if (audioTrack) {
        audioTrack.enabled = !audioTrack.enabled;
        setAudioEnabled(audioTrack.enabled);
        await api.toggleVoiceAudio(channelId);
      }
    }
  };

  const toggleVideo = async () => {
    if (!videoEnabled && !localStream?.getVideoTracks().length) {
      // Need to get video stream first
      try {
        const stream = await navigator.mediaDevices.getUserMedia({ video: true });
        const videoTrack = stream.getVideoTracks()[0];
        localStream?.addTrack(videoTrack);

        if (localVideoRef.current) {
          localVideoRef.current.srcObject = localStream;
        }

        // Add video track to all peer connections
        peerConnections.forEach((peer) => {
          const sender = peer.connection.getSenders().find(s => s.track?.kind === 'video');
          if (!sender) {
            peer.connection.addTrack(videoTrack, localStream!);
          }
        });

        setVideoEnabled(true);
        await api.toggleVoiceVideo(channelId);
      } catch (error) {
        console.error("Failed to enable video:", error);
        toast.error("Failed to enable video. Please check your camera permissions.");
        return;
      }
    } else {
      const videoTrack = localStream?.getVideoTracks()[0];
      if (videoTrack) {
        videoTrack.enabled = !videoTrack.enabled;
        setVideoEnabled(videoTrack.enabled);
        await api.toggleVoiceVideo(channelId);
      }
    }
  };

  const toggleScreenShare = async () => {
    if (!screenSharing) {
      try {
        // Get display media with audio option for system audio
        const stream = await navigator.mediaDevices.getDisplayMedia({ 
          video: {
            displaySurface: "monitor",
            logicalSurface: true,
            cursor: "always"
          } as any,
          audio: true
        });
        console.log("✅ Got screen share stream:", {
          videoTracks: stream.getVideoTracks().length,
          audioTracks: stream.getAudioTracks().length,
          videoSettings: stream.getVideoTracks()[0]?.getSettings()
        });
        setScreenStream(stream); // useEffect will handle setting srcObject

        // Replace or add video track with screen track in all peer connections
        const screenTrack = stream.getVideoTracks()[0];
        for (const [userId, peer] of peerConnections.entries()) {
          const sender = peer.connection.getSenders().find(s => s.track?.kind === 'video');
          if (sender) {
            // Replace existing video track
            await sender.replaceTrack(screenTrack);
          } else if (localStream) {
            // Add new video track if none exists
            peer.connection.addTrack(screenTrack, localStream);
            
            // Renegotiate connection after adding track
            const offer = await peer.connection.createOffer();
            await peer.connection.setLocalDescription(offer);
            
            if (signalingSocket.current) {
              signalingSocket.current.send(JSON.stringify({
                type: "offer",
                target_user_id: userId,
                offer: offer
              }));
            }
          }
        }

        // Handle stream ending (user stops sharing via browser UI)
        screenTrack.onended = () => {
          toggleScreenShare();
        };

        setScreenSharing(true);
        await api.toggleVoiceScreen(channelId);
        toast.info("Screen sharing started");
      } catch (error) {
        console.error("Failed to start screen sharing:", error);
        toast.error("Failed to start screen sharing. Please allow screen capture permissions.");
      }
    } else {
      screenStream?.getTracks().forEach(track => track.stop());
      setScreenStream(null);

      // Switch back to camera if video was enabled, or remove video track
      peerConnections.forEach((peer) => {
        const sender = peer.connection.getSenders().find(s => s.track?.kind === 'video');
        if (sender) {
          if (videoEnabled && localStream) {
            const cameraTrack = localStream.getVideoTracks()[0];
            if (cameraTrack) {
              sender.replaceTrack(cameraTrack);
            } else {
              // Remove the track if no camera
              peer.connection.removeTrack(sender);
            }
          } else {
            // Remove the track entirely
            peer.connection.removeTrack(sender);
          }
        }
      });

      setScreenSharing(false);
      await api.toggleVoiceScreen(channelId);
      toast.info("Screen sharing stopped");
    }
  };

  const connectToSignalingServer = () => {
    const API_URL = process.env.NEXT_PUBLIC_API_URL || "http://localhost:8000";
    const wsUrl = API_URL.replace(/^http/, 'ws') + `/api/voice/channels/${channelId}/signal`;
    
    const ws = new WebSocket(wsUrl);
    
    ws.onopen = () => {
      // Send authentication
      ws.send(JSON.stringify({ user_id: user?.id }));
    };

    ws.onmessage = async (event) => {
      const message = JSON.parse(event.data);
      
      switch (message.type) {
        case "user_joined":
          // Add new participant to the list
          setParticipants(prev => {
            // Don't add if already exists
            if (prev.some(p => p.user_id === message.user_id)) return prev;
            return [...prev, {
              user_id: message.user_id,
              username: message.username,
              avatar_url: message.avatar_url,
              audio_enabled: true,
              video_enabled: false,
              screen_sharing: false
            }];
          });
          // Create peer connection for new user
          await createPeerConnection(message.user_id, true);
          toast.info(`${message.username} joined the channel`);
          break;

        case "user_left":
          // Remove participant from the list
          setParticipants(prev => prev.filter(p => p.user_id !== message.user_id));
          // Remove peer connection
          const peer = peerConnections.get(message.user_id);
          if (peer) {
            peer.connection.close();
            peerConnections.delete(message.user_id);
            setPeerConnections(new Map(peerConnections));
          }
          // Clean up audio analyzer
          audioAnalyzersRef.current.delete(message.user_id);
          break;

        case "offer":
          await handleOffer(message.from_user_id, message.offer);
          break;

        case "answer":
          await handleAnswer(message.from_user_id, message.answer);
          break;

        case "ice_candidate":
          await handleIceCandidate(message.from_user_id, message.candidate);
          break;

        case "audio_toggled":
          updateParticipantAudio(message.user_id, message.audio_enabled);
          break;

        case "video_toggled":
          updateParticipantVideo(message.user_id, message.video_enabled);
          break;

        case "screen_toggled":
          updateParticipantScreen(message.user_id, message.screen_sharing);
          break;
      }
    };

    ws.onerror = (error) => {
      console.error("Signaling socket error:", error);
    };

    ws.onclose = () => {
      console.log("Signaling socket closed");
    };

    signalingSocket.current = ws;
  };

  const setupAudioAnalysis = (userId: string, stream: MediaStream) => {
    try {
      if (!audioContextRef.current) {
        audioContextRef.current = new (window.AudioContext || (window as any).webkitAudioContext)();
      }

      const audioContext = audioContextRef.current;
      const audioTracks = stream.getAudioTracks();
      
      if (audioTracks.length === 0) return;

      const source = audioContext.createMediaStreamSource(stream);
      const analyser = audioContext.createAnalyser();
      analyser.fftSize = 512;
      analyser.smoothingTimeConstant = 0.8;
      
      source.connect(analyser);
      audioAnalyzersRef.current.set(userId, analyser);

      // Monitor audio levels
      const dataArray = new Uint8Array(analyser.frequencyBinCount);
      const checkAudioLevel = () => {
        if (!audioAnalyzersRef.current.has(userId)) return;

        analyser.getByteFrequencyData(dataArray);
        const average = dataArray.reduce((a, b) => a + b, 0) / dataArray.length;
        
        // Threshold for considering someone is speaking
        const isSpeaking = average > 10;

        setSpeakingUsers(prev => {
          const newSet = new Set(prev);
          if (isSpeaking) {
            newSet.add(userId);
          } else {
            newSet.delete(userId);
          }
          return newSet;
        });

        requestAnimationFrame(checkAudioLevel);
      };

      checkAudioLevel();
    } catch (error) {
      console.error("Failed to setup audio analysis:", error);
    }
  };

  const createPeerConnection = async (userId: string, createOffer: boolean) => {
    const pc = new RTCPeerConnection(iceServers);
    const remoteStream = new MediaStream();

    // Add local tracks to peer connection
    if (localStream) {
      localStream.getTracks().forEach(track => {
        console.log(`➕ Adding ${track.kind} track to peer connection for user ${userId}:`, {
          enabled: track.enabled,
          muted: track.muted,
          readyState: track.readyState
        });
        pc.addTrack(track, localStream);
      });
    }

    // Handle incoming tracks
    pc.ontrack = (event) => {
      console.log(`📥 Received ${event.track.kind} track from user ${userId}:`, {
        enabled: event.track.enabled,
        muted: event.track.muted,
        readyState: event.track.readyState
      });
      event.streams[0].getTracks().forEach(track => {
        remoteStream.addTrack(track);
      });
      
      // Set up audio analysis for this remote stream
      setupAudioAnalysis(userId, remoteStream);
    };

    // Handle ICE candidates
    pc.onicecandidate = (event) => {
      if (event.candidate && signalingSocket.current) {
        signalingSocket.current.send(JSON.stringify({
          type: "ice_candidate",
          target_user_id: userId,
          candidate: event.candidate
        }));
      }
    };

    // Store peer connection
    const newPeerConnections = new Map(peerConnections);
    newPeerConnections.set(userId, { connection: pc, remoteStream });
    setPeerConnections(newPeerConnections);

    // Create offer if initiator
    if (createOffer) {
      const offer = await pc.createOffer();
      await pc.setLocalDescription(offer);

      if (signalingSocket.current) {
        signalingSocket.current.send(JSON.stringify({
          type: "offer",
          target_user_id: userId,
          offer: offer
        }));
      }
    }
  };

  const handleOffer = async (userId: string, offer: RTCSessionDescriptionInit) => {
    let peer = peerConnections.get(userId);
    
    if (!peer) {
      await createPeerConnection(userId, false);
      peer = peerConnections.get(userId);
    }

    if (peer) {
      await peer.connection.setRemoteDescription(new RTCSessionDescription(offer));
      const answer = await peer.connection.createAnswer();
      await peer.connection.setLocalDescription(answer);

      if (signalingSocket.current) {
        signalingSocket.current.send(JSON.stringify({
          type: "answer",
          target_user_id: userId,
          answer: answer
        }));
      }
    }
  };

  const handleAnswer = async (userId: string, answer: RTCSessionDescriptionInit) => {
    const peer = peerConnections.get(userId);
    if (peer) {
      await peer.connection.setRemoteDescription(new RTCSessionDescription(answer));
    }
  };

  const handleIceCandidate = async (userId: string, candidate: RTCIceCandidateInit) => {
    const peer = peerConnections.get(userId);
    if (peer) {
      await peer.connection.addIceCandidate(new RTCIceCandidate(candidate));
    }
  };

  const updateParticipantAudio = (userId: string, enabled: boolean) => {
    setParticipants(prev => prev.map(p => 
      p.user_id === userId ? { ...p, audio_enabled: enabled } : p
    ));
  };

  const updateParticipantVideo = (userId: string, enabled: boolean) => {
    setParticipants(prev => prev.map(p => 
      p.user_id === userId ? { ...p, video_enabled: enabled } : p
    ));
  };

  const updateParticipantScreen = (userId: string, sharing: boolean) => {
    setParticipants(prev => prev.map(p => 
      p.user_id === userId ? { ...p, screen_sharing: sharing } : p
    ));
  };

  if (!joined) {
    return (
      <div className="flex-1 flex flex-col items-center justify-center bg-[#0c0e12] p-8">
      <div className="text-center space-y-6 max-w-md">
        <div className="w-20 h-20 mx-auto bg-primary/10 rounded-full flex items-center justify-center">
          <Volume2 className="w-10 h-10 text-primary" />
        </div>
        <div>
          <h2 className="text-2xl font-bold text-foreground mb-2">{channelName}</h2>
          <p className="text-muted-foreground">
            Join to start voice and video chatting with your friends
          </p>
        </div>
        <Button
          onClick={handleJoin}
          size="lg"
          className="bg-primary hover:bg-primary/90 text-primary-foreground"
        >
          Join Voice
        </Button>
      </div>
      </div>
    );
  }

  return (
    <div className="flex-1 flex flex-col bg-[#0c0e12]">
      {/* Header */}
      <div className="h-16 border-b border-border px-6 flex items-center justify-between">
        <div className="flex items-center gap-3">
          <Volume2 className="w-5 h-5 text-muted-foreground" />
          <h1 className="font-semibold text-lg">{channelName}</h1>
          <div className="flex items-center gap-2 text-sm text-muted-foreground">
            <Users className="w-4 h-4" />
            <span>{participants.length} {participants.length === 1 ? 'member' : 'members'}</span>
          </div>
        </div>
      </div>

      {/* Screen Share & Video Grid */}
      <div className="flex-1 overflow-y-auto p-6">
        {(() => {
          // Check for screen sharers
          const localSharing = screenSharing;
          const remoteScreenSharers = Array.from(peerConnections.entries())
            .filter(([userId, peer]) => {
              const participant = participants.find(p => p.user_id === userId);
              return participant?.screen_sharing;
            });

          const activeScreenShare = focusedScreenShare 
            ? remoteScreenSharers.find(([userId]) => userId === focusedScreenShare) 
            : remoteScreenSharers[0];

          // If local user is sharing screen, show focused view
          if (localSharing && remoteScreenSharers.length === 0) {
            return (
              <div className="h-full flex flex-col gap-4">
                {/* Main Screen Share View - Local */}
                <div className="flex-1 bg-black rounded-lg overflow-hidden relative">
                  <video
                    ref={screenVideoRef}
                    autoPlay
                    muted
                    playsInline
                    className="w-full h-full object-contain"
                  />
                  <div className="absolute top-4 left-4 bg-black/80 px-4 py-2 rounded-lg flex items-center gap-3">
                    <Monitor className="w-5 h-5 text-primary" />
                    <div>
                      <div className="text-sm font-semibold text-white">You are presenting</div>
                      <div className="text-xs text-gray-400">Screen Share</div>
                    </div>
                  </div>
                </div>

                {/* Participant Thumbnails */}
                <div className="h-32 flex gap-2 overflow-x-auto pb-2">
                  {/* Local user thumbnail */}
                  <div className="flex-shrink-0 w-40 h-full bg-[#161921] rounded-lg overflow-hidden relative">
                    {videoEnabled ? (
                      <video
                        ref={localVideoRef}
                        autoPlay
                        muted
                        playsInline
                        className="w-full h-full object-cover mirror"
                      />
                    ) : (
                      <div className="w-full h-full flex items-center justify-center">
                        {user?.avatar_url ? (
                          <img
                            src={user.avatar_url.startsWith('http') ? user.avatar_url : `${process.env.NEXT_PUBLIC_API_URL || "http://localhost:8000"}${user.avatar_url}`}
                            alt={user.username}
                            className="w-12 h-12 rounded-full object-cover"
                          />
                        ) : (
                          <div className="w-12 h-12 rounded-full bg-primary flex items-center justify-center text-lg font-semibold">
                            {user?.username?.charAt(0).toUpperCase() || "U"}
                          </div>
                        )}
                      </div>
                    )}
                    <div className="absolute bottom-1 left-1 right-1 bg-black/70 px-2 py-0.5 rounded text-xs text-white truncate">
                      {user?.username} (You)
                    </div>
                    <div className="absolute top-1 right-1 bg-primary p-1 rounded">
                      <Monitor className="w-3 h-3" />
                    </div>
                  </div>

                  {/* Remote participants thumbnails */}
                  {Array.from(peerConnections.entries()).map(([userId, peer]) => {
                    const participant = participants.find(p => p.user_id === userId);
                    return (
                      <div 
                        key={userId} 
                        className="flex-shrink-0 w-40 h-full bg-[#161921] rounded-lg overflow-hidden relative"
                      >
                        {participant?.video_enabled ? (
                          <video
                            ref={(el) => {
                              if (el && peer.remoteStream && !participant?.screen_sharing) {
                                el.srcObject = peer.remoteStream;
                              }
                            }}
                            autoPlay
                            playsInline
                            className="w-full h-full object-cover"
                          />
                        ) : (
                          <div className="w-full h-full flex items-center justify-center">
                            {participant?.avatar_url ? (
                              <img
                                src={participant.avatar_url.startsWith('http') ? participant.avatar_url : `${process.env.NEXT_PUBLIC_API_URL || "http://localhost:8000"}${participant.avatar_url}`}
                                alt={participant.username}
                                className="w-12 h-12 rounded-full object-cover"
                              />
                            ) : (
                              <div className="w-12 h-12 rounded-full bg-primary flex items-center justify-center text-lg font-semibold">
                                {participant?.username?.charAt(0).toUpperCase() || "U"}
                              </div>
                            )}
                          </div>
                        )}
                        <div className="absolute bottom-1 left-1 right-1 bg-black/70 px-2 py-0.5 rounded text-xs text-white truncate">
                          {participant?.username}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            );
          }

          // If remote user is sharing screen, show focused view
          if (remoteScreenSharers.length > 0) {
            const [sharerId, sharerPeer] = remoteScreenSharers[0];
            const sharer = participants.find(p => p.user_id === sharerId);

            return (
              <div className="h-full flex flex-col gap-4">
                {/* Main Screen Share View */}
                <div className="flex-1 bg-black rounded-lg overflow-hidden relative">
                  <video
                    ref={(el) => {
                      if (el && sharerPeer.remoteStream) {
                        el.srcObject = sharerPeer.remoteStream;
                      }
                    }}
                    autoPlay
                    playsInline
                    className="w-full h-full object-contain"
                  />
                  <div className="absolute top-4 left-4 bg-black/80 px-4 py-2 rounded-lg flex items-center gap-3">
                    <Monitor className="w-5 h-5 text-primary" />
                    <div>
                      <div className="text-sm font-semibold text-white">{sharer?.username || "User"} is presenting</div>
                      <div className="text-xs text-gray-400">Screen Share</div>
                    </div>
                  </div>
                  {remoteScreenSharers.length > 1 && (
                    <div className="absolute top-4 right-4 text-xs bg-black/80 px-3 py-1 rounded text-white">
                      +{remoteScreenSharers.length - 1} more sharing
                    </div>
                  )}
                </div>

                {/* Participant Thumbnails */}
                <div className="h-32 flex gap-2 overflow-x-auto pb-2">
                  {/* Local user thumbnail */}
                  <div className="flex-shrink-0 w-40 h-full bg-[#161921] rounded-lg overflow-hidden relative">
                    {videoEnabled ? (
                      <video
                        ref={localVideoRef}
                        autoPlay
                        muted
                        playsInline
                        className="w-full h-full object-cover mirror"
                      />
                    ) : (
                      <div className="w-full h-full flex items-center justify-center">
                        {user?.avatar_url ? (
                          <img
                            src={user.avatar_url.startsWith('http') ? user.avatar_url : `${process.env.NEXT_PUBLIC_API_URL || "http://localhost:8000"}${user.avatar_url}`}
                            alt={user.username}
                            className="w-12 h-12 rounded-full object-cover"
                          />
                        ) : (
                          <div className="w-12 h-12 rounded-full bg-primary flex items-center justify-center text-lg font-semibold">
                            {user?.username?.charAt(0).toUpperCase() || "U"}
                          </div>
                        )}
                      </div>
                    )}
                    <div className="absolute bottom-1 left-1 right-1 bg-black/70 px-2 py-0.5 rounded text-xs text-white truncate">
                      {user?.username} (You)
                    </div>
                  </div>

                  {/* Remote participants thumbnails */}
                  {Array.from(peerConnections.entries()).map(([userId, peer]) => {
                    const participant = participants.find(p => p.user_id === userId);
                    return (
                      <div 
                        key={userId} 
                        className="flex-shrink-0 w-40 h-full bg-[#161921] rounded-lg overflow-hidden relative cursor-pointer hover:ring-2 hover:ring-primary transition-all"
                        onClick={() => participant?.screen_sharing ? setFocusedScreenShare(userId) : null}
                      >
                        {participant?.video_enabled ? (
                          <video
                            ref={(el) => {
                              if (el && peer.remoteStream && !participant?.screen_sharing) {
                                el.srcObject = peer.remoteStream;
                              }
                            }}
                            autoPlay
                            playsInline
                            className="w-full h-full object-cover"
                          />
                        ) : (
                          <div className="w-full h-full flex items-center justify-center">
                            {participant?.avatar_url ? (
                              <img
                                src={participant.avatar_url.startsWith('http') ? participant.avatar_url : `${process.env.NEXT_PUBLIC_API_URL || "http://localhost:8000"}${participant.avatar_url}`}
                                alt={participant.username}
                                className="w-12 h-12 rounded-full object-cover"
                              />
                            ) : (
                              <div className="w-12 h-12 rounded-full bg-primary flex items-center justify-center text-lg font-semibold">
                                {participant?.username?.charAt(0).toUpperCase() || "U"}
                              </div>
                            )}
                          </div>
                        )}
                        <div className="absolute bottom-1 left-1 right-1 bg-black/70 px-2 py-0.5 rounded text-xs text-white truncate">
                          {participant?.username}
                        </div>
                        {participant?.screen_sharing && (
                          <div className="absolute top-1 right-1 bg-primary p-1 rounded">
                            <Monitor className="w-3 h-3" />
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>
            );
          }

          // Normal grid view (no screen sharing)
          return (
            <div className={`grid gap-4 ${
              participants.length > 1 || videoEnabled
                ? participants.length <= 2 ? 'grid-cols-1 lg:grid-cols-2' : 
                  participants.length <= 4 ? 'grid-cols-2' : 
                  'grid-cols-2 lg:grid-cols-3'
                : 'grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 xl:grid-cols-6'
            }`}>
          {/* Local user */}
          <div className="bg-[#161921] rounded-lg overflow-hidden aspect-video relative group">
            {videoEnabled || screenSharing ? (
              <>
                {screenSharing && screenVideoRef.current ? (
                  <video
                    ref={screenVideoRef}
                    autoPlay
                    muted
                    playsInline
                    className="w-full h-full object-cover"
                  />
                ) : (
                  <video
                    ref={localVideoRef}
                    autoPlay
                    muted
                    playsInline
                    className="w-full h-full object-cover mirror"
                  />
                )}
              </>
            ) : (
              <div className="w-full h-full flex items-center justify-center">
                {user?.avatar_url ? (
                  <div className={`relative ${user?.id && speakingUsers.has(user.id) ? 'speaking-avatar' : ''}`}>
                    <img
                      src={user.avatar_url.startsWith('http') ? user.avatar_url : `${process.env.NEXT_PUBLIC_API_URL || "http://localhost:8000"}${user.avatar_url}`}
                      alt={user.username}
                      className="w-24 h-24 rounded-full object-cover"
                    />
                  </div>
                ) : (
                  <div className={`w-24 h-24 rounded-full bg-primary flex items-center justify-center text-3xl font-semibold ${user?.id && speakingUsers.has(user.id) ? 'speaking-avatar' : ''}`}>
                    {user?.username?.charAt(0).toUpperCase() || "U"}
                  </div>
                )}
              </div>
            )}
            <div className="absolute bottom-2 left-2 bg-black/70 px-3 py-1 rounded-full flex items-center gap-2">
              <span className="text-sm font-medium text-white">
                {user?.username} (You)
              </span>
              {audioEnabled ? (
                <Mic className="w-4 h-4 text-green-500" />
              ) : (
                <MicOff className="w-4 h-4 text-red-500" />
              )}
            </div>
            {screenSharing && (
              <div className="absolute top-2 right-2 bg-primary px-2 py-1 rounded text-xs font-semibold">
                Sharing Screen
              </div>
            )}
          </div>

          {/* Remote participants */}
          {Array.from(peerConnections.entries()).map(([userId, peer]) => {
            const participant = participants.find(p => p.user_id === userId);
            const isSpeaking = speakingUsers.has(userId);
            return (
              <div key={userId} className="bg-[#161921] rounded-lg overflow-hidden aspect-video relative group">
                {participant?.video_enabled || participant?.screen_sharing ? (
                  <video
                    ref={(el) => {
                      if (el && peer.remoteStream) {
                        el.srcObject = peer.remoteStream;
                        remoteVideosRef.current.set(userId, el);
                      }
                    }}
                    autoPlay
                    playsInline
                    className="w-full h-full object-cover"
                  />
                ) : (
                  <div className="w-full h-full flex items-center justify-center">
                    {participant?.avatar_url ? (
                      <div className={`relative ${isSpeaking ? 'speaking-avatar' : ''}`}>
                        <img
                          src={participant.avatar_url.startsWith('http') ? participant.avatar_url : `${process.env.NEXT_PUBLIC_API_URL || "http://localhost:8000"}${participant.avatar_url}`}
                          alt={participant.username}
                          className="w-24 h-24 rounded-full object-cover"
                        />
                      </div>
                    ) : (
                      <div className={`w-24 h-24 rounded-full bg-primary flex items-center justify-center text-3xl font-semibold ${isSpeaking ? 'speaking-avatar' : ''}`}>
                        {participant?.username?.charAt(0).toUpperCase() || "U"}
                      </div>
                    )}
                  </div>
                )}
                <div className="absolute bottom-2 left-2 bg-black/70 px-3 py-1 rounded-full flex items-center gap-2">
                  <span className="text-sm font-medium text-white">
                    {participant?.username || "Unknown"}
                  </span>
                  {participant?.audio_enabled ? (
                    <Mic className="w-4 h-4 text-green-500" />
                  ) : (
                    <MicOff className="w-4 h-4 text-red-500" />
                  )}
                </div>
                {participant?.screen_sharing && (
                  <div className="absolute top-2 right-2 bg-primary px-2 py-1 rounded text-xs font-semibold">
                    Sharing Screen
                  </div>
                )}
              </div>
            );
          })}
            </div>
          );
        })()}
      </div>

      {/* Controls Bar */}
      <div className="h-24 border-t border-border px-6 flex items-center justify-center gap-4">
        <Button
          variant="ghost"
          size="lg"
          onClick={toggleAudio}
          className={`h-12 w-12 rounded-full ${
            audioEnabled 
              ? 'bg-[#161921] hover:bg-[#1e2129]' 
              : 'bg-red-500 hover:bg-red-600 text-white'
          }`}
          title={audioEnabled ? "Mute" : "Unmute"}
        >
          {audioEnabled ? <Mic className="w-5 h-5" /> : <MicOff className="w-5 h-5" />}
        </Button>

        <Button
          variant="ghost"
          size="lg"
          onClick={toggleVideo}
          className={`h-12 w-12 rounded-full ${
            videoEnabled 
              ? 'bg-[#161921] hover:bg-[#1e2129]' 
              : 'bg-red-500 hover:bg-red-600 text-white'
          }`}
          title={videoEnabled ? "Turn off camera" : "Turn on camera"}
        >
          {videoEnabled ? <Video className="w-5 h-5" /> : <VideoOff className="w-5 h-5" />}
        </Button>

        <Button
          variant="ghost"
          size="lg"
          onClick={toggleScreenShare}
          className={`h-12 w-12 rounded-full ${
            screenSharing 
              ? 'bg-primary hover:bg-primary/90 text-primary-foreground' 
              : 'bg-[#161921] hover:bg-[#1e2129]'
          }`}
          title={screenSharing ? "Stop sharing" : "Share screen"}
        >
          {screenSharing ? <MonitorOff className="w-5 h-5" /> : <Monitor className="w-5 h-5" />}
        </Button>

        <Button
          variant="ghost"
          size="lg"
          onClick={handleLeave}
          className="h-12 w-12 rounded-full bg-red-500 hover:bg-red-600 text-white ml-4"
          title="Disconnect"
        >
          <PhoneOff className="w-5 h-5" />
        </Button>
      </div>
    </div>
  );
}

