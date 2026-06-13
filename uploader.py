import os
import pickle
from googleapiclient.discovery import build
from googleapiclient.http import MediaFileUpload
from google_auth_oauthlib.flow import InstalledAppFlow
from google.auth.transport.requests import Request

SCOPES = ["https://www.googleapis.com/auth/youtube.upload"]
TOKEN_FILE = os.path.join(os.path.dirname(os.path.abspath(__file__)), "token.pickle")
CLIENT_SECRETS_FILE = os.path.join(os.path.dirname(os.path.abspath(__file__)), "client_secrets.json")

def get_authenticated_service():
    """Authenticates the user and returns the YouTube API service object."""
    credentials = None
    
    # Load cached token if available
    if os.path.exists(TOKEN_FILE):
        with open(TOKEN_FILE, "rb") as token:
            credentials = pickle.load(token)
            
    # If there are no valid credentials available, let the user log in
    if not credentials or not credentials.valid:
        if credentials and credentials.expired and credentials.refresh_token:
            print("Refreshing YouTube credentials...")
            credentials.refresh(Request())
        else:
            if not os.path.exists(CLIENT_SECRETS_FILE):
                raise FileNotFoundError(
                    f"Missing client_secrets.json in {os.path.dirname(os.path.abspath(__file__))}. "
                    "Please download it from the Google Cloud Console and save it here to authenticate."
                )
            print("Initiating YouTube OAuth2 flow...")
            flow = InstalledAppFlow.from_client_secrets_file(CLIENT_SECRETS_FILE, SCOPES)
            # Starts a local web server to complete authorization
            credentials = flow.run_local_server(port=0, authorization_prompt_message="")
            
        # Save credentials for future runs
        with open(TOKEN_FILE, "wb") as token:
            pickle.dump(credentials, token)
            
    return build("youtube", "v3", credentials=credentials)

def upload_short(
    filepath: str,
    title: str,
    description: str,
    tags: list = None,
    privacy_status: str = "public"
) -> str:
    """
    Uploads a video file to YouTube.
    Automatically tags it as #Shorts and ensures correct upload parameters.
    """
    if not os.path.exists(filepath):
        raise FileNotFoundError(f"Video file not found at {filepath}")
        
    print(f"Authenticating with YouTube API for uploading: {title}...")
    youtube = get_authenticated_service()
    
    # Ensure title contains #Shorts
    if "#Shorts" not in title and "#shorts" not in title:
        title = f"{title} #Shorts"
        
    body = {
        "snippet": {
            "title": title[:100],  # YouTube title limit
            "description": description,
            "tags": tags or ["Shorts", "automation", "YouTubeShorts"],
            "categoryId": "22"  # People & Blogs
        },
        "status": {
            "privacyStatus": privacy_status,  # public, private, or unlisted
            "selfDeclaredMadeForKids": False
        }
    }
    
    # Media upload handler
    media = MediaFileUpload(
        filepath,
        mimetype="video/mp4",
        chunksize=1024 * 1024, # 1MB chunks
        resumable=True
    )
    
    print(f"Uploading file {filepath} ({os.path.getsize(filepath) / 1024 / 1024:.2f} MB)...")
    request = youtube.videos().insert(
        part="snippet,status",
        body=body,
        media_body=media
    )
    
    response = None
    while response is None:
        status, response = request.next_chunk()
        if status:
            print(f"Upload progress: {int(status.progress() * 100)}%")
            
    video_id = response.get("id")
    print(f"Short successfully uploaded! Video ID: {video_id}")
    return video_id

if __name__ == "__main__":
    print("YouTube uploader module loaded. Place client_secrets.json in this folder to run authentication.")
